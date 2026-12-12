/* Módulo de Caja Registradora y Punto de Venta (POS) */
import DB from '../database/db.js';
import UI from '../utils/ui.js';
import Icons from '../utils/icons.js';
import DashboardModule from './dashboard.js';
import ProductsModule from './products.js';

let carrito = [];
let ventaRapidaProducto = null;
let ventaRapidaCantidad = 1;

const SalesModule = {
    /**
     * Inicializa el módulo, bindea eventos y renderiza las ventas del día
     */
    init: function () {
        carrito = [];
        this.renderCarrito();
        this.renderVentasHoy();
        this.renderResumenFinanciero();
        this.resetMetodoPago();
        this.bindEvents();
    },

    /**
     * Restablece el método de pago por defecto a Efectivo
     */
    resetMetodoPago: function () {
        const inputMetodo = document.getElementById('metodo-pago');
        if (inputMetodo) inputMetodo.value = 'Efectivo';

        const btnEfectivo = document.getElementById('btn-metodo-efectivo');
        const btnTransf = document.getElementById('btn-metodo-transferencia');
        if (btnEfectivo && btnTransf) {
            btnEfectivo.classList.add('active');
            btnTransf.classList.remove('active');
        }
    },

    /**
     * Vincula listeners para interacción en el Punto de Venta (POS)
     */
    bindEvents: function () {
        // Selector interactivo de Método de Pago (Efectivo / Transferencia)
        const toggleButtons = document.querySelectorAll('#metodo-pago-toggle .btn-metodo');
        const inputMetodo = document.getElementById('metodo-pago');

        toggleButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                toggleButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const metodo = btn.getAttribute('data-metodo');
                if (inputMetodo) {
                    inputMetodo.value = metodo;
                }
            });
        });

        // Input Escáner de Barras
        const scanInput = document.getElementById('scan-input');
        if (scanInput) {
            scanInput.addEventListener('keydown', (e) => this.handleScan(e));
            // Asegura foco constante en el buscador de códigos
            scanInput.addEventListener('blur', () => {
                // Pequeño retardo por si el usuario cambia a un input manual
                setTimeout(() => {
                    if (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'SELECT') {
                        scanInput.focus();
                    }
                }, 2000);
            });
        }

        // Buscador Predictivo por Nombre
        const searchVenta = document.getElementById('search-venta');
        if (searchVenta) {
            searchVenta.addEventListener('keyup', () => this.buscarParaVenta());
        }

        // Botón Vaciar Carrito
        const btnVaciar = document.getElementById('btn-vaciar-carrito');
        if (btnVaciar) {
            btnVaciar.addEventListener('click', () => {
                if (carrito.length > 0 && confirm('¿Desea vaciar el carrito actual?')) {
                    carrito = [];
                    this.renderCarrito();
                    UI.showToast('Carrito vaciado');
                }
            });
        }

        // Botón Registrar Venta (Cobrar)
        const btnCobrar = document.getElementById('btn-cobrar-venta');
        if (btnCobrar) {
            const nuevoBtn = btnCobrar.cloneNode(true);
            btnCobrar.parentNode.replaceChild(nuevoBtn, btnCobrar);
            nuevoBtn.addEventListener('click', async () => await this.finalizarVenta());
        }

        // Manejador global de teclado para F10 y redirección al escáner (evita duplicados)
        const handleGlobalKeydown = (e) => {
            const sectionVentas = document.getElementById('sec-ventas');
            if (!sectionVentas || !sectionVentas.classList.contains('active')) return;

            // F10: Finalizar y cobrar
            if (e.key === 'F10') {
                e.preventDefault();
                this.finalizarVenta(); // Llamada fire and forget (puede ser asíncrona)
                return;
            }

            // Redireccionar teclado al escáner si no se está escribiendo en otro input
            if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
                const active = document.activeElement;
                if (active && (active.tagName === 'INPUT' || active.tagName === 'SELECT' || active.tagName === 'TEXTAREA')) {
                    return;
                }
                const scanInput = document.getElementById('scan-input');
                if (scanInput) {
                    scanInput.focus();
                }
            }
        };

        if (window._salesGlobalKeydown) {
            window.removeEventListener('keydown', window._salesGlobalKeydown);
        }
        window._salesGlobalKeydown = handleGlobalKeydown;
        window.addEventListener('keydown', handleGlobalKeydown);

        // Botón Imprimir Ticket Modal
        const btnImprimir = document.getElementById('btn-imprimir-ticket');
        if (btnImprimir) {
            btnImprimir.addEventListener('click', () => window.print());
        }

        // Controles de cantidad de Venta Rápida
        const btnVrMinus = document.getElementById('btn-vr-minus');
        const btnVrPlus = document.getElementById('btn-vr-plus');
        
        if (btnVrMinus) btnVrMinus.addEventListener('click', () => this.cambiarCantidadVentaRapida(-1));
        if (btnVrPlus) btnVrPlus.addEventListener('click', () => this.cambiarCantidadVentaRapida(1));

        // Botón Confirmar Venta Rápida
        const btnConfirmarVR = document.getElementById('btn-confirmar-venta-rapida');
        if (btnConfirmarVR) {
            const nuevoBtn = btnConfirmarVR.cloneNode(true);
            btnConfirmarVR.parentNode.replaceChild(nuevoBtn, btnConfirmarVR);
            nuevoBtn.addEventListener('click', async () => await this.confirmarVentaRapida());
        }

        // Botón Exportar Ventas de Caja
        const btnExportarCaja = document.getElementById('btn-exportar-ventas-csv');
        if (btnExportarCaja) {
            btnExportarCaja.addEventListener('click', () => this.exportarCajaCSV());
        }
    },

    /**
     * Procesa el evento de entrada del lector de códigos de barras (Tecla Enter)
     */
    handleScan: function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const codigo = e.target.value.trim();
            if (!codigo) return;

            this.agregarAlCarrito(codigo);
            e.target.value = '';
            e.target.focus();
        }
    },

    /**
     * Realiza búsqueda predictiva interactiva por coincidencia en nombres de producto
     */
    buscarParaVenta: function () {
        const q = document.getElementById('search-venta').value.toLowerCase().trim();
        const resDiv = document.getElementById('busqueda-resultado');
        
        if (!resDiv) return;

        if (q.length < 2) {
            resDiv.innerHTML = '';
            return;
        }

        const productos = DB.get('productos');
        const resultados = productos.filter(p => p.nombre.toLowerCase().includes(q));

        if (resultados.length === 0) {
            resDiv.innerHTML = '<div style="padding: 12px; color: var(--neutral-400); text-align: center;">No hay productos con ese nombre.</div>';
            return;
        }

        resDiv.innerHTML = '';
        resultados.slice(0, 5).forEach(p => {
            const isLow = p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5);
            const item = document.createElement('div');
            item.className = 'dropdown-item';
            item.innerHTML = `
                <div class="item-title">
                    <span>${UI.escapeHtml(p.nombre)}</span>
                    <span>${UI.formatCurrency(p.precio)}</span>
                </div>
                <div class="item-desc">
                    <span>Cod: ${UI.escapeHtml(p.codigo)}</span>
                    <span style="color: ${isLow ? 'var(--danger-light)' : 'var(--accent-light)'}; font-weight: 600;">
                        Stock Disp: ${p.stock} uds
                    </span>
                </div>
            `;
            item.addEventListener('click', () => {
                this.agregarAlCarrito(p.codigo);
                document.getElementById('search-venta').value = '';
                resDiv.innerHTML = '';
                document.getElementById('scan-input').focus();
            });
            resDiv.appendChild(item);
        });
    },

    /**
     * Agrega un producto al carrito de compras
     * @param {string} codigo Código de barras del producto
     */
    agregarAlCarrito: function (codigo) {
        const p = DB.findProductoByCodigo(codigo);

        if (!p) {
            UI.showToast(`Producto no registrado en catálogo (Código: ${codigo})`, true);
            return;
        }

        if (p.stock <= 0) {
            UI.showToast(`El producto "${p.nombre}" se encuentra agotado`, true);
            return;
        }

        const existente = carrito.find(item => item.codigo === p.codigo);

        if (existente) {
            if (existente.cantidad >= p.stock) {
                UI.showToast(`Solo existen ${p.stock} unidades de este producto en inventario`, true);
                return;
            }
            existente.cantidad++;
            existente.subtotal = existente.cantidad * existente.precio;
        } else {
            carrito.push({
                codigo: p.codigo,
                nombre: p.nombre,
                precio: p.precio,
                precioCosto: p.precioCosto || 0,
                cantidad: 1,
                subtotal: p.precio
            });
        }

        this.renderCarrito();
        UI.showToast(`"${p.nombre}" agregado al carrito`);
    },

    /**
     * Dibuja los elementos del carrito en la tabla del POS
     */
    renderCarrito: function () {
        const tbody = document.getElementById('tabla-carrito');
        const totalEl = document.getElementById('venta-total');
        if (!tbody) return;

        if (carrito.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--neutral-400); padding: 24px;">
                Caja lista. Escanee códigos de barras o busque productos arriba.
            </td></tr>`;
            if (totalEl) totalEl.textContent = '0.00';
            return;
        }

        tbody.innerHTML = '';
        let total = 0;

        carrito.forEach((item, index) => {
            total += item.subtotal;
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight: 600; color: var(--neutral-900); font-size: 13.5px;">${UI.escapeHtml(item.nombre)}</td>
                <td style="text-align: center;">
                    <div style="display: flex; align-items: center; justify-content: center; gap: 6px;">
                        <button class="btn btn-gray btn-cant-change" data-idx="${index}" data-dir="-1" style="width: 28px; height: 28px; min-height: auto; padding: 0; font-size: 14px; font-weight: bold;">-</button>
                        <span style="font-weight: 700; width: 24px; text-align: center; font-size: 13.5px;">${item.cantidad}</span>
                        <button class="btn btn-gray btn-cant-change" data-idx="${index}" data-dir="1" style="width: 28px; height: 28px; min-height: auto; padding: 0; font-size: 14px; font-weight: bold;">+</button>
                    </div>
                </td>
                <td style="font-weight: 700; text-align: right; font-size: 13.5px;">${UI.formatCurrency(item.subtotal)}</td>
                <td style="text-align: center;">
                    <button class="btn-text btn-text-red btn-eliminar-cart" data-idx="${index}" style="padding: 4px;" title="Eliminar ítem">
                        ${Icons.get('trash')}
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        if (totalEl) totalEl.textContent = total.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        Icons.replace(tbody);

        // Vincular acciones en carrito
        this.bindCartActionButtons();
    },

    /**
     * Bindea listeners interactivos a los botones dentro del carrito
     */
    bindCartActionButtons: function () {
        // Botones de Incrementar / Decrementar cantidad
        document.querySelectorAll('#tabla-carrito .btn-cant-change').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-idx'));
                const dir = parseInt(btn.getAttribute('data-dir'));
                this.modificarCantidadCarrito(idx, dir);
            });
        });

        // Botón Eliminar del carrito
        document.querySelectorAll('#tabla-carrito .btn-eliminar-cart').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-idx'));
                carrito.splice(idx, 1);
                this.renderCarrito();
                UI.showToast('Producto removido del carrito', true);
            });
        });
    },

    /**
     * Modifica la cantidad de un ítem en el carrito con validación de límites
     */
    modificarCantidadCarrito: function (idx, dir) {
        const item = carrito[idx];
        const productos = DB.get('productos');
        const p = productos.find(prod => prod.codigo === item.codigo);

        if (!p) return;

        const nuevaCant = item.cantidad + dir;

        if (nuevaCant <= 0) {
            carrito.splice(idx, 1);
            UI.showToast('Producto removido del carrito', true);
        } else if (nuevaCant > p.stock) {
            UI.showToast(`Solo existen ${p.stock} unidades en stock`, true);
        } else {
            item.cantidad = nuevaCant;
            item.subtotal = nuevaCant * item.precio;
        }

        this.renderCarrito();
    },

    /**
     * Descuenta el stock usando lógica FEFO (First Expired, First Out)
     * @param {object} producto El producto a descontar
     * @param {number} cantidad La cantidad a descontar
     */
    descontarStockFEFO: function (producto, cantidad) {
        if (!producto.lotes || producto.lotes.length === 0) {
            // Sin lotes, descuento directo
            producto.stock -= cantidad;
            return;
        }

        // Ordenar lotes: los que vencen primero van primero (FEFO)
        // Lotes sin fecha van al final
        const lotesActivos = producto.lotes.filter(l => l.stock > 0);
        lotesActivos.sort((a, b) => {
            if (!a.vencimiento) return 1;
            if (!b.vencimiento) return -1;
            return a.vencimiento.localeCompare(b.vencimiento);
        });

        let restante = cantidad;
        for (const lote of lotesActivos) {
            if (restante <= 0) break;
            const descontar = Math.min(lote.stock, restante);
            lote.stock -= descontar;
            restante -= descontar;
        }

        // Recalcular campos raíz desde los lotes
        if (typeof ProductsModule.recalcularDesdeLotes === 'function') {
            ProductsModule.recalcularDesdeLotes(producto);
        } else {
            producto.stock = producto.lotes.reduce((sum, l) => sum + l.stock, 0);
        }
    },

    /**
     * Finaliza la venta del carrito descontando stock (FEFO) y registrando en caja
     */
    finalizarVenta: async function () {
        if (carrito.length === 0) {
            UI.showToast("El carrito de compras está vacío", true);
            return;
        }

        const productos = DB.get('productos');
        const ventas = DB.get('ventas');
        const metodo = document.getElementById('metodo-pago').value;

        // Validar doblemente existencias
        for (const item of carrito) {
            const p = productos.find(prod => prod.codigo === item.codigo);
            if (!p || p.stock < item.cantidad) {
                UI.showToast(`Inventario insuficiente para el producto "${item.nombre}"`, true);
                return;
            }
        }

        // Registrar descuento de inventario con FEFO
        const productosActualizados = [];
        carrito.forEach(item => {
            const p = productos.find(prod => prod.codigo === item.codigo);
            if (p) {
                // Capturar precioCosto actual del producto
                item.precioCosto = p.precioCosto || 0;
                this.descontarStockFEFO(p, item.cantidad);
                productosActualizados.push(p);
            }
        });
        await DB.upsertProducts(productosActualizados);

        // Crear registro de venta
        const totalVenta = carrito.reduce((sum, item) => sum + item.subtotal, 0);
        const ventaId = `V-${Date.now()}`;
        const nuevaVenta = {
            id: ventaId,
            fecha: new Date().toISOString(),
            total: totalVenta,
            metodo,
            items: carrito.map(item => ({
                codigo: item.codigo,
                nombre: item.nombre,
                precio: item.precio,
                precioCosto: item.precioCosto || 0,
                cantidad: item.cantidad,
                subtotal: item.subtotal
            }))
        };

        const success = await DB.insert('ventas', nuevaVenta);

        if (success) {
            UI.showToast(`Venta por ${UI.formatCurrency(totalVenta)} registrada exitosamente`);
        }
        
        // Generar ticket visual
        this.renderTicket(nuevaVenta);
        
        // Vaciar caja
        carrito = [];
        this.renderCarrito();
        this.renderVentasHoy();
        this.renderResumenFinanciero();

        // Actualizar el resto de módulos en tiempo real
        DashboardModule.renderKPIs();
        DashboardModule.renderActivity();
        DashboardModule.renderLowStockAlerts();
        ProductsModule.render();
    },

    /**
     * Dibuja los elementos del ticket en el modal de recibo para impresión
     * @param {object} venta Objeto de datos de la venta efectuada
     */
    renderTicket: function (venta) {
        const fechaObj = new Date(venta.fecha);
        document.getElementById('ticket-fecha').textContent = fechaObj.toLocaleDateString('es-CO');
        document.getElementById('ticket-hora').textContent = fechaObj.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: true });
        document.getElementById('ticket-id').textContent = venta.id;
        document.getElementById('ticket-metodo').textContent = venta.metodo;

        const body = document.getElementById('ticket-items-body');
        if (!body) return;

        body.innerHTML = '';
        venta.items.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    ${item.cantidad} x ${UI.escapeHtml(item.nombre.substring(0, 20))}
                    <br>
                    <span style="font-size: 9px; margin-left: 15px;">Precio Unitario: ${UI.formatCurrency(item.precio)}</span>
                </td>
                <td style="text-align: right; font-weight: 700; vertical-align: bottom;">${UI.formatCurrency(item.subtotal)}</td>
            `;
            body.appendChild(tr);
        });

        document.getElementById('ticket-total-neto').textContent = UI.formatCurrency(venta.total);
        UI.openModal('modal-ticket');
    },

    /**
     * Calcula los totales financieros de las ventas de hoy
     * @returns {object} { totalVentas, totalInversion, totalGanancia }
     */
    calcularFinancieroHoy: function () {
        const ventas = DB.get('ventas');
        const hoy = new Date().toISOString().split('T')[0];
        const ventasHoy = ventas.filter(v => v && typeof v.fecha === 'string' && v.fecha.indexOf(hoy) === 0);

        let totalVentas = 0;
        let totalInversion = 0;

        ventasHoy.forEach(v => {
            totalVentas += v.total || 0;
            if (v.items) {
                v.items.forEach(item => {
                    totalInversion += (item.precioCosto || 0) * (item.cantidad || 1);
                });
            }
        });

        return {
            totalVentas,
            totalInversion,
            totalGanancia: totalVentas - totalInversion,
            transacciones: ventasHoy.length
        };
    },

    /**
     * Renderiza el panel de resumen financiero en la sección POS
     */
    renderResumenFinanciero: function () {
        const datos = this.calcularFinancieroHoy();

        const elVentas = document.getElementById('pos-total-ventas');
        const elInversion = document.getElementById('pos-total-inversion');
        const elGanancia = document.getElementById('pos-total-ganancia');

        if (elVentas) elVentas.textContent = UI.formatCurrency(datos.totalVentas);
        if (elInversion) elInversion.textContent = UI.formatCurrency(datos.totalInversion);
        if (elGanancia) elGanancia.textContent = UI.formatCurrency(datos.totalGanancia);
    },

    /**
     * Dibuja la lista de ventas del día en la sección del POS
     */
    renderVentasHoy: function () {
        const ventas = DB.get('ventas');
        const hoy = new Date().toISOString().split('T')[0];
        
        // Filtrar y ordenar de más reciente a más antigua (con validación de tipos para evitar crashes)
        const ventasHoy = ventas
            .filter(v => v && typeof v.fecha === 'string' && v.fecha.indexOf(hoy) === 0)
            .reverse();

        const tbody = document.getElementById('tabla-ventas-hoy');
        if (!tbody) return;

        if (ventasHoy.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--neutral-400); padding: 15px; font-size: 13px;">
                No se registran ventas el día de hoy.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = '';
        ventasHoy.forEach(v => {
            const hora = UI.formatTime(v.fecha);
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight: 600;">${hora}</td>
                <td><span class="stock-pill" style="background-color: var(--neutral-100); color: var(--neutral-650); padding: 2px 6px; font-size: 11px;">${v.metodo}</span></td>
                <td style="font-weight: 700; color: var(--accent-light); text-align: right;">${UI.formatCurrency(v.total)}</td>
                <td style="text-align: center;">
                    <button class="btn btn-blue btn-detalle-venta" data-id="${v.id}" style="padding: 4px; min-height: 28px; width: 28px;" title="Ver desglose y reimprimir">
                        ${Icons.get('search')}
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        Icons.replace(tbody);
        
        // Asignar listeners a botones de detalles
        document.querySelectorAll('#tabla-ventas-hoy .btn-detalle-venta').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                this.mostrarDetalleTransaccion(id);
            });
        });
    },

    /**
     * Abre y dibuja los detalles completos de una transacción en un modal de desglose
     * @param {string} id ID de la venta
     */
    mostrarDetalleTransaccion: function (id) {
        const ventas = DB.get('ventas');
        const v = ventas.find(vent => vent.id === id);
        if (!v) return;

        const content = document.getElementById('detalle-venta-contenido');
        if (!content) return;

        const fechaObj = new Date(v.fecha);

        // Calcular inversión y ganancia de esta venta
        let inversionVenta = 0;
        v.items.forEach(item => {
            inversionVenta += (item.precioCosto || 0) * (item.cantidad || 1);
        });
        const gananciaVenta = v.total - inversionVenta;

        let itemsHtml = '';
        v.items.forEach(item => {
            itemsHtml += `
                <tr>
                    <td style="font-weight: 500;">${UI.escapeHtml(item.nombre)}</td>
                    <td style="text-align: center;">${item.cantidad}</td>
                    <td style="text-align: right; font-weight: 600;">${UI.formatCurrency(item.subtotal)}</td>
                </tr>
            `;
        });

        content.innerHTML = `
            <div class="historial-detalles-box">
                <div class="hist-meta-item">
                    <span>Código de Venta:</span>
                    <strong>${v.id}</strong>
                </div>
                <div class="hist-meta-item">
                    <span>Fecha y Hora:</span>
                    <strong>${fechaObj.toLocaleDateString('es-CO')} ${UI.formatTime(v.fecha)}</strong>
                </div>
                <div class="hist-meta-item">
                    <span>Método de Pago:</span>
                    <strong>${v.metodo}</strong>
                </div>
                
                <h3 style="font-size: 14px; font-weight: 700; color: var(--neutral-900); margin: 15px 0 6px;">Productos Vendidos:</h3>
                <div class="card-container" style="margin-bottom: 0;">
                    <table class="modern-table small-table">
                        <thead>
                            <tr>
                                <th>Producto</th>
                                <th style="text-align: center;">Cant</th>
                                <th style="text-align: right;">Subtotal</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${itemsHtml}
                        </tbody>
                    </table>
                </div>
                <div class="total-display" style="margin-top: 12px; margin-bottom: 0; padding: 10px 14px;">
                    <span class="total-label" style="font-size: 11px;">Total Venta:</span>
                    <span class="total-amount" style="font-size: 20px;">${UI.formatCurrency(v.total)}</span>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px;">
                    <div style="background: hsl(25, 90%, 96%); border-radius: var(--radius-sm); padding: 8px 12px; border: 1px solid hsl(25, 60%, 88%);">
                        <span style="font-size: 10px; font-weight: 600; color: hsl(25, 70%, 45%); text-transform: uppercase;">Inversión</span>
                        <p style="font-size: 16px; font-weight: 700; color: hsl(25, 80%, 35%); margin-top: 2px;">${UI.formatCurrency(inversionVenta)}</p>
                    </div>
                    <div style="background: hsl(152, 70%, 95%); border-radius: var(--radius-sm); padding: 8px 12px; border: 1px solid hsl(152, 50%, 82%);">
                        <span style="font-size: 10px; font-weight: 600; color: hsl(152, 60%, 35%); text-transform: uppercase;">Ganancia</span>
                        <p style="font-size: 16px; font-weight: 700; color: hsl(152, 69%, 30%); margin-top: 2px;">${UI.formatCurrency(gananciaVenta)}</p>
                    </div>
                </div>
            </div>
        `;

        // Configura botón de reimpresión de ticket en modal
        const btnReimprimir = document.getElementById('btn-reimprimir-ticket-modal');
        if (btnReimprimir) {
            const nuevoBtn = btnReimprimir.cloneNode(true);
            btnReimprimir.parentNode.replaceChild(nuevoBtn, btnReimprimir);
            nuevoBtn.addEventListener('click', () => {
                UI.closeModal('modal-detalle-venta');
                this.renderTicket(v);
            });
        }

        UI.openModal('modal-detalle-venta');
    },

    /**
     * Exporta el libro diario de ventas de hoy a formato CSV
     */
    exportarCajaCSV: function () {
        const ventas = DB.get('ventas');
        const hoy = new Date().toISOString().split('T')[0];
        const ventasHoy = ventas.filter(v => v && typeof v.fecha === 'string' && v.fecha.indexOf(hoy) === 0);

        if (ventasHoy.length === 0) {
            UI.showToast("No se registran ventas para exportar hoy", true);
            return;
        }

        const headers = ["Código Venta", "Fecha y Hora ISO", "Hora Local", "Método de Pago", "Productos Detalle", "Total Cobrado", "Inversión", "Ganancia"];
        const rows = ventasHoy.map(v => {
            const productosStr = v.items.map(item => `${item.cantidad} x ${item.nombre}`).join(' | ');
            let inversion = 0;
            v.items.forEach(item => {
                inversion += (item.precioCosto || 0) * (item.cantidad || 1);
            });
            return [
                v.id,
                v.fecha,
                UI.formatTime(v.fecha),
                v.metodo,
                productosStr,
                v.total,
                inversion,
                v.total - inversion
            ];
        });

        UI.exportToCSV(headers, rows, `cierre-caja-${hoy}.csv`);
    },

    /* ==========================================================================
       Venta Rápida Express (Desde catálogo de productos)
       ========================================================================== */
    /**
     * Carga y abre la ventana modal de venta rápida express
     * @param {string} codigo Código del producto
     */
    abrirVentaRapida: function (codigo) {
        const productos = DB.get('productos');
        const p = productos.find(prod => prod.codigo === codigo);

        if (!p) return;

        if (p.stock <= 0) {
            UI.showToast("El producto seleccionado se encuentra agotado", true);
            return;
        }

        ventaRapidaProducto = p;
        ventaRapidaCantidad = 1;

        document.getElementById('vr-nombre').textContent = p.nombre;
        document.getElementById('vr-codigo').textContent = p.codigo;
        document.getElementById('vr-precio').textContent = p.precio.toLocaleString('es-CO', { minimumFractionDigits: 2 });
        document.getElementById('vr-stock').textContent = `${p.stock} uds`;

        this.actualizarVentaRapidaUI();
        UI.openModal('modal-venta-rapida');
    },

    /**
     * Modifica la cantidad de venta en el panel express de venta rápida
     * @param {number} delta Variación de cantidad
     */
    cambiarCantidadVentaRapida: function (delta) {
        if (!ventaRapidaProducto) return;

        const nuevaCant = ventaRapidaCantidad + delta;

        if (nuevaCant < 1) return;
        if (nuevaCant > ventaRapidaProducto.stock) {
            UI.showToast(`Máximo existencias disponibles: ${ventaRapidaProducto.stock} uds`, true);
            return;
        }

        ventaRapidaCantidad = nuevaCant;
        this.actualizarVentaRapidaUI();
    },

    /**
     * Actualiza los cálculos e indicadores del modal de venta rápida
     */
    actualizarVentaRapidaUI: function () {
        if (!ventaRapidaProducto) return;

        document.getElementById('vr-cantidad').textContent = ventaRapidaCantidad;
        const subtotal = ventaRapidaCantidad * ventaRapidaProducto.precio;
        document.getElementById('vr-subtotal').textContent = subtotal.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    /**
     * Confirma y concreta la venta rápida express con FEFO y tracking de costos
     */
    confirmarVentaRapida: async function () {
        if (!ventaRapidaProducto) return;

        const productos = DB.get('productos');
        const ventas = DB.get('ventas');
        const metodo = document.getElementById('vr-metodo').value;

        const p = productos.find(prod => prod.codigo === ventaRapidaProducto.codigo);

        if (!p || p.stock < ventaRapidaCantidad) {
            UI.showToast("Error de stock: existencias insuficientes", true);
            return;
        }

        // Descontar existencias con FEFO
        this.descontarStockFEFO(p, ventaRapidaCantidad);
        await DB.update('productos', 'codigo', p.codigo, p);

        // Registrar venta con precioCosto
        const totalVenta = ventaRapidaCantidad * ventaRapidaProducto.precio;
        const ventaId = `V-${Date.now()}`;
        const nuevaVenta = {
            id: ventaId,
            fecha: new Date().toISOString(),
            total: totalVenta,
            metodo,
            items: [{
                codigo: p.codigo,
                nombre: p.nombre,
                precio: p.precio,
                precioCosto: p.precioCosto || 0,
                cantidad: ventaRapidaCantidad,
                subtotal: totalVenta
            }]
        };

        const success = await DB.insert('ventas', nuevaVenta);

        if (success) {
            UI.showToast(`Venta express registrada exitosamente`);
        }
        UI.closeModal('modal-venta-rapida');
        
        // Abrir ticket de venta
        this.renderTicket(nuevaVenta);

        // Recargar datos
        this.renderVentasHoy();
        this.renderResumenFinanciero();
        DashboardModule.init();
        ProductsModule.render();
    }
};

export default SalesModule;

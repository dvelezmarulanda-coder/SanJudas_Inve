/* Módulo de Catálogo e Inventario de Productos */
import DB from '../database/db.js';
import UI from '../utils/ui.js';
import Icons from '../utils/icons.js';
import DashboardModule from './dashboard.js';

const ProductsModule = {
    /**
     * Inicializa el módulo, bindea eventos y renderiza los productos e inventario
     */
    init: function () {
        this.render();
        this.bindEvents();
    },

    /**
     * Vincula los listeners de eventos para interactuar con la UI de productos e inventario
     */
    bindEvents: function () {
        // Buscador por teclado
        const searchInput = document.getElementById('search-prod');
        if (searchInput) {
            searchInput.addEventListener('keyup', () => this.render());
        }

        // Filtro por nivel de stock y vencimiento
        const filterStock = document.getElementById('filter-stock-status');
        if (filterStock) {
            filterStock.addEventListener('change', () => this.render());
        }

        // Botón abrir modal nuevo producto
        const btnNuevo = document.getElementById('btn-nuevo-producto');
        if (btnNuevo) {
            btnNuevo.addEventListener('click', () => {
                this.resetForm();
                UI.openModal('modal-producto');
            });
        }

        // Botón abrir modal producto existente (restock rápido)
        const btnExistente = document.getElementById('btn-producto-existente');
        if (btnExistente) {
            btnExistente.addEventListener('click', () => {
                this.resetRestockForm();
                UI.openModal('modal-producto-existente');
                setTimeout(() => {
                    document.getElementById('restock-codigo')?.focus();
                }, 300);
            });
        }

        // Búsqueda en tiempo real para restock
        const restockCodigo = document.getElementById('restock-codigo');
        if (restockCodigo) {
            restockCodigo.addEventListener('keyup', () => this.buscarParaRestock());
            restockCodigo.addEventListener('change', () => this.buscarParaRestock());
            restockCodigo.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.buscarParaRestock();
                    document.getElementById('restock-vencimiento')?.focus();
                }
            });
        }

        // Botón guardar restock
        const btnGuardarRestock = document.getElementById('btn-guardar-restock');
        if (btnGuardarRestock) {
            const nuevoBtn = btnGuardarRestock.cloneNode(true);
            btnGuardarRestock.parentNode.replaceChild(nuevoBtn, btnGuardarRestock);
            nuevoBtn.addEventListener('click', async () => await this.guardarRestock());
        }

        // Botón confirmar ajuste modal de inventario
        const btnConfirmarAjuste = document.getElementById('btn-confirmar-ajuste');
        if (btnConfirmarAjuste) {
            const nuevoBtn = btnConfirmarAjuste.cloneNode(true);
            btnConfirmarAjuste.parentNode.replaceChild(nuevoBtn, btnConfirmarAjuste);
            nuevoBtn.addEventListener('click', async () => await this.confirmarAjuste());
        }

        // Botón guardar producto
        const btnGuardar = document.getElementById('btn-guardar-producto');
        if (btnGuardar) {
            // Elimina listeners antiguos para evitar duplicados
            const nuevoBtn = btnGuardar.cloneNode(true);
            btnGuardar.parentNode.replaceChild(nuevoBtn, btnGuardar);
            nuevoBtn.addEventListener('click', async () => await this.guardar());
        }

        // Botón exportar CSV
        const btnExportar = document.getElementById('btn-exportar-productos-csv');
        if (btnExportar) {
            btnExportar.addEventListener('click', () => this.exportarCSV());
        }

        // Botón e input importar CSV/Excel/JSON
        const btnImportar = document.getElementById('btn-importar-productos-csv');
        const inputImportar = document.getElementById('input-importar-productos-file');

        if (btnImportar && inputImportar) {
            const nuevoBtn = btnImportar.cloneNode(true);
            btnImportar.parentNode.replaceChild(nuevoBtn, btnImportar);
            nuevoBtn.addEventListener('click', () => {
                const newInput = document.getElementById('input-importar-productos-file');
                if (newInput) newInput.click();
            });

            const nuevoInput = inputImportar.cloneNode(true);
            inputImportar.parentNode.replaceChild(nuevoInput, inputImportar);
            nuevoInput.addEventListener('change', (e) => this.importarArchivo(e));
        }

        // === Cálculo interactivo Costo + Ganancia% → Precio de Venta ===
        const inputCosto = document.getElementById('prod-costo');
        const inputGanancia = document.getElementById('prod-ganancia');
        const inputPrecio = document.getElementById('prod-precio');

        if (inputCosto && inputGanancia && inputPrecio) {
            const calcularPrecioDesdeMargen = () => {
                const costo = parseFloat(inputCosto.value) || 0;
                const ganancia = parseFloat(inputGanancia.value) || 0;
                if (costo > 0 && ganancia > 0) {
                    const precioCalculado = costo * (1 + ganancia / 100);
                    inputPrecio.value = precioCalculado.toFixed(2);
                }
            };

            inputCosto.addEventListener('input', calcularPrecioDesdeMargen);
            inputGanancia.addEventListener('input', calcularPrecioDesdeMargen);

            inputPrecio.addEventListener('input', () => {
                const costo = parseFloat(inputCosto.value) || 0;
                const precio = parseFloat(inputPrecio.value) || 0;
                if (costo > 0 && precio > 0) {
                    const gananciaCalc = ((precio - costo) / costo) * 100;
                    inputGanancia.value = Math.round(gananciaCalc);
                }
            });
        }
    },

    /**
     * Genera el HTML de estado de vencimiento para un lote individual
     * @param {object} lote El objeto de lote { vencimiento, stock }
     * @returns {string} HTML con badge de color
     */
    renderLoteBadge: function (lote) {
        if (!lote.vencimiento) {
            return `<span style="color: var(--neutral-400); font-style: italic; font-size: 13px;">Sin fecha (${lote.stock} uds)</span>`;
        }

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fVenc = new Date(lote.vencimiento + 'T00:00:00');
        fVenc.setHours(0, 0, 0, 0);

        const diffTime = fVenc.getTime() - hoy.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const fechaFormateada = UI.escapeHtml(lote.vencimiento);

        if (diffDays < 0) {
            return `<span class="stock-pill pill-red" style="font-size: 12px; padding: 3px 8px; font-weight: 700; display: inline-block; margin: 2px 0;">🔴 Vencido ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        } else if (diffDays <= 30) {
            return `<span class="stock-pill" style="background-color: var(--secondary-soft); color: var(--secondary); font-size: 12px; padding: 3px 8px; font-weight: 700; border: 1px solid hsl(var(--secondary-h), 80%, 90%); display: inline-block; margin: 2px 0;">⚠️ ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        } else {
            return `<span class="stock-pill pill-green" style="font-size: 12px; padding: 3px 8px; font-weight: 600; display: inline-block; margin: 2px 0;">🟢 ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        }
    },

    /**
     * Renderiza la tabla unificada de productos e inventario aplicando búsquedas y filtros
     */
    render: function () {
        const query = document.getElementById('search-prod')?.value.toLowerCase() || "";
        const stockFilter = document.getElementById('filter-stock-status')?.value || "todos";
        const productos = DB.get('productos');
        const tbody = document.getElementById('tabla-productos');

        if (!tbody) return;

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);

        // Filtrar productos
        const filtrados = productos.filter(p => {
            const matchQuery = p.nombre.toLowerCase().includes(query) ||
                p.codigo.toLowerCase().includes(query) ||
                (p.laboratorio && p.laboratorio.toLowerCase().includes(query)) ||
                (p.proveedor && p.proveedor.toLowerCase().includes(query));

            let matchStock = true;
            if (stockFilter === "bajo") {
                matchStock = p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5);
            } else if (stockFilter === "ok") {
                matchStock = p.stock > (p.stockMinimo !== undefined ? p.stockMinimo : 5);
            } else if (stockFilter === "vencidos") {
                const lotes = p.lotes && p.lotes.length > 0 ? p.lotes.filter(l => l.stock > 0) : (p.vencimiento ? [{ vencimiento: p.vencimiento, stock: p.stock }] : []);
                matchStock = lotes.some(l => {
                    if (!l.vencimiento) return false;
                    const fVenc = new Date(l.vencimiento + 'T00:00:00');
                    fVenc.setHours(0, 0, 0, 0);
                    const diffDays = Math.ceil((fVenc.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
                    return diffDays <= 30;
                });
            }

            return matchQuery && matchStock;
        });

        if (filtrados.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 40px; color: var(--neutral-400);">
                No se encontraron productos registrados en inventario. 
                Haga clic en "+ Nuevo Producto" para comenzar.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        filtrados.forEach(p => {
            const isLowStock = p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5);
            
            // Generar HTML de vencimientos múltiples
            let fechaVencimientoHtml = '';
            const lotesActivos = (p.lotes || []).filter(l => l.stock > 0);

            if (lotesActivos.length === 0) {
                if (p.vencimiento) {
                    fechaVencimientoHtml = this.renderLoteBadge({ vencimiento: p.vencimiento, stock: p.stock });
                } else {
                    fechaVencimientoHtml = '<span style="color: var(--neutral-400); font-style: italic; font-size: 13px;">Sin fecha</span>';
                }
            } else if (lotesActivos.length === 1) {
                fechaVencimientoHtml = this.renderLoteBadge(lotesActivos[0]);
            } else {
                lotesActivos.sort((a, b) => {
                    if (!a.vencimiento) return 1;
                    if (!b.vencimiento) return -1;
                    return a.vencimiento.localeCompare(b.vencimiento);
                });
                fechaVencimientoHtml = '<div style="display: flex; flex-direction: column; gap: 2px;">';
                lotesActivos.forEach(lote => {
                    fechaVencimientoHtml += this.renderLoteBadge(lote);
                });
                fechaVencimientoHtml += '</div>';
            }

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><code style="background-color: var(--neutral-100); padding: 4px 8px; border-radius: var(--radius-sm); font-size: 12.5px; font-weight: 500; border: 1px solid var(--neutral-200);">${UI.escapeHtml(p.codigo)}</code></td>
                <td>
                    <div style="font-weight: 600; color: var(--neutral-900); font-size: 14.5px;">${UI.escapeHtml(p.nombre)}</div>
                    ${p.infoExtra ? `<div title="${UI.escapeHtml(p.infoExtra)}" style="cursor: help; font-size: 12px; color: var(--neutral-500); margin-top: 2px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">📝 ${UI.escapeHtml(p.infoExtra)}</div>` : ''}
                </td>
                <td><span style="color: var(--neutral-700); font-size: 13.5px;">${UI.escapeHtml(p.laboratorio || '-')}</span></td>
                <td>${fechaVencimientoHtml}</td>
                <td style="text-align: center;">
                    <div style="display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                        <button class="btn-stock-quick btn-stock-minus" data-code="${p.codigo}" title="Restar 1 unidad (-1)">-</button>
                        <span class="stock-pill ${isLowStock ? 'pill-red' : 'pill-green'}">${p.stock} uds</span>
                        <button class="btn-stock-quick btn-stock-plus" data-code="${p.codigo}" title="Sumar 1 unidad (+1)">+</button>
                    </div>
                </td>
                <td style="font-weight: 700; color: var(--neutral-900); font-size: 14.5px;">${UI.formatCurrency(p.precio)}</td>
                <td style="text-align: right;">
                    <div style="display: flex; gap: 6px; justify-content: flex-end; align-items: center;">
                        <button class="btn btn-orange btn-ajuste-stock-modal" data-code="${p.codigo}" style="padding: 6px 10px; min-height: 32px; font-size: 12px;" title="Ajustar existencias (Compras, mermas, auditoría)">
                            ${Icons.get('adjust')} Ajustar
                        </button>
                        <button class="btn btn-blue btn-editar-prod-form" data-code="${p.codigo}" style="padding: 6px 10px; min-height: 32px; font-size: 12px;" title="Editar producto">
                            ${Icons.get('edit')} Editar
                        </button>
                        <button class="btn btn-red btn-eliminar-prod" data-code="${p.codigo}" style="padding: 6px 10px; min-height: 32px; font-size: 12px;" title="Eliminar producto">
                            ${Icons.get('trash')} Eliminar
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Bindeo dinámico de botones de acciones dentro de la tabla
        this.bindTableActionButtons();
    },

    /**
     * Bindea eventos a los botones de ajuste, edición y eliminación inyectados dinámicamente en la tabla
     */
    bindTableActionButtons: function () {
        // Botones Ajustar Stock Modal
        document.querySelectorAll('#tabla-productos .btn-ajuste-stock-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-code');
                this.abrirModalAjuste(code);
            });
        });

        // Botones Rápido Menos (-1)
        document.querySelectorAll('#tabla-productos .btn-stock-minus').forEach(btn => {
            btn.addEventListener('click', async () => {
                const code = btn.getAttribute('data-code');
                await this.ajusteRapido(code, -1);
            });
        });

        // Botones Rápido Más (+1)
        document.querySelectorAll('#tabla-productos .btn-stock-plus').forEach(btn => {
            btn.addEventListener('click', async () => {
                const code = btn.getAttribute('data-code');
                await this.ajusteRapido(code, 1);
            });
        });

        // Botones Editar
        document.querySelectorAll('#tabla-productos .btn-editar-prod-form').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-code');
                this.editar(code);
            });
        });

        // Botones Eliminar
        document.querySelectorAll('#tabla-productos .btn-eliminar-prod').forEach(btn => {
            btn.addEventListener('click', async () => {
                const code = btn.getAttribute('data-code');
                await this.eliminar(code);
            });
        });
    },

    /**
     * Realiza un ajuste de stock de una unidad rápidamente (+1 / -1)
     * Aplica FEFO para restar (descuenta del lote que vence primero)
     */
    ajusteRapido: async function (codigo, delta) {
        const productos = DB.get('productos');
        const idx = productos.findIndex(p => p.codigo === codigo);
        if (idx === -1) return;

        const p = productos[idx];
        const nuevoStock = p.stock + delta;

        if (nuevoStock < 0) {
            UI.showToast("El stock de existencias no puede ser menor a cero", true);
            return;
        }

        // Ajustar lotes
        if (p.lotes && p.lotes.length > 0) {
            if (delta > 0) {
                // Sumar al último lote (el más reciente)
                const ultimoLote = p.lotes[p.lotes.length - 1];
                ultimoLote.stock += delta;
            } else {
                // Restar del lote que vence primero (FEFO)
                const lotesActivos = p.lotes.filter(l => l.stock > 0);
                lotesActivos.sort((a, b) => {
                    if (!a.vencimiento) return 1;
                    if (!b.vencimiento) return -1;
                    return a.vencimiento.localeCompare(b.vencimiento);
                });
                let restante = Math.abs(delta);
                for (const lote of lotesActivos) {
                    if (restante <= 0) break;
                    const descontar = Math.min(lote.stock, restante);
                    lote.stock -= descontar;
                    restante -= descontar;
                }
            }
        }

        this.recalcularDesdeLotes(p);

        const success = await DB.update('productos', 'codigo', p.codigo, p);
        if (success) {
            UI.showToast(`Stock de "${p.nombre}" actualizado a ${p.stock} unidades`);
        }
        
        this.render();
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
    },

    /**
     * Abre el modal de ajuste fino de inventario cargando los datos
     */
    abrirModalAjuste: function (codigo) {
        const productos = DB.get('productos');
        const p = productos.find(prod => prod.codigo === codigo);
        if (!p) return;

        document.getElementById('ajuste-cod').value = p.codigo;
        document.getElementById('ajuste-nombre').textContent = p.nombre;
        document.getElementById('ajuste-stock-actual').textContent = p.stock;
        document.getElementById('ajuste-cant').value = '';
        document.getElementById('ajuste-motivo').value = 'Compra';

        UI.openModal('modal-ajuste');
        setTimeout(() => {
            document.getElementById('ajuste-cant')?.focus();
        }, 300);
    },

    /**
     * Procesa y guarda el ajuste fino ingresado en el modal
     */
    confirmarAjuste: async function () {
        const codigo = document.getElementById('ajuste-cod').value;
        const cant = parseInt(document.getElementById('ajuste-cant').value);
        const motivo = document.getElementById('ajuste-motivo').value;

        if (isNaN(cant) || cant === 0) {
            UI.showToast("Por favor, ingrese una cantidad válida y diferente de cero", true);
            return;
        }

        const productos = DB.get('productos');
        const idx = productos.findIndex(p => p.codigo === codigo);
        if (idx === -1) return;

        const p = productos[idx];
        const nuevoStock = p.stock + cant;

        if (nuevoStock < 0) {
            UI.showToast("El stock resultante no puede ser menor a cero. Revisa la cantidad ingresada.", true);
            return;
        }

        const stockAnterior = p.stock;

        // Ajustar lotes
        if (p.lotes && p.lotes.length > 0) {
            if (cant > 0) {
                const ultimoLote = p.lotes[p.lotes.length - 1];
                ultimoLote.stock += cant;
            } else {
                const lotesActivos = p.lotes.filter(l => l.stock > 0);
                lotesActivos.sort((a, b) => {
                    if (!a.vencimiento) return 1;
                    if (!b.vencimiento) return -1;
                    return a.vencimiento.localeCompare(b.vencimiento);
                });
                let restante = Math.abs(cant);
                for (const lote of lotesActivos) {
                    if (restante <= 0) break;
                    const descontar = Math.min(lote.stock, restante);
                    lote.stock -= descontar;
                    restante -= descontar;
                }
            }
        }

        this.recalcularDesdeLotes(p);

        const success = await DB.update('productos', 'codigo', p.codigo, p);
        if (success) {
            UI.showToast(`Stock de "${p.nombre}" modificado de ${stockAnterior} a ${p.stock} (${motivo})`);
        }
        UI.closeModal('modal-ajuste');
        
        this.render();
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
    },

    /**
     * Carga de manera dinámica el selector de proveedores
     */
    cargarSelectProveedores: function () {
        const select = document.getElementById('prod-proveedor');
        if (!select) return;

        const proveedores = DB.get('proveedores');
        select.innerHTML = '<option value="">Sin proveedor</option>';
        
        proveedores.forEach(p => {
            const option = document.createElement('option');
            option.value = p.nombre;
            option.textContent = `${p.nombre} (${p.laboratorio || 'General'})`;
            select.appendChild(option);
        });
    },

    /**
     * Recalcula los campos raíz stock y vencimiento a partir de los lotes activos
     * @param {object} producto El objeto de producto
     */
    recalcularDesdeLotes: function (producto) {
        if (!producto.lotes || producto.lotes.length === 0) {
            producto.stock = 0;
            producto.vencimiento = null;
            return;
        }

        // Filtrar lotes con stock > 0
        const lotesActivos = producto.lotes.filter(l => l.stock > 0);
        producto.stock = lotesActivos.reduce((sum, l) => sum + l.stock, 0);

        // El vencimiento raíz = la fecha más próxima entre los lotes activos
        const lotesConFecha = lotesActivos.filter(l => l.vencimiento);
        if (lotesConFecha.length > 0) {
            lotesConFecha.sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));
            producto.vencimiento = lotesConFecha[0].vencimiento;
        } else {
            producto.vencimiento = null;
        }
    },

    /**
     * Guarda o actualiza un producto en la base de datos
     */
    guardar: async function () {
        const productos = DB.get('productos');
        const codigo = document.getElementById('prod-codigo').value.trim();
        const nombre = document.getElementById('prod-nombre').value.trim();
        const laboratorio = document.getElementById('prod-lab').value.trim();
        const precioCosto = parseFloat(document.getElementById('prod-costo').value) || 0;
        const ganancia = parseFloat(document.getElementById('prod-ganancia').value) || 0;
        const precio = parseFloat(document.getElementById('prod-precio').value) || 0;
        const stock = parseInt(document.getElementById('prod-stock').value) || 0;
        let stockMinimo = parseInt(document.getElementById('prod-stock-minimo').value);
        if (isNaN(stockMinimo) || stockMinimo < 0) {
            stockMinimo = 5;
        }
        const vencimiento = document.getElementById('prod-vencimiento').value;
        const fechaIngreso = document.getElementById('prod-ingreso').value;
        const infoExtra = document.getElementById('prod-info-extra').value.trim();
        const editId = document.getElementById('prod-edit-id').value;

        // Validaciones rigurosas
        if (!codigo || !nombre || isNaN(precio) || precio < 0 || isNaN(stock) || stock < 0) {
            UI.showToast('Por favor, diligencie los campos obligatorios (*) de manera correcta', true);
            return;
        }

        if (editId) {
            // Operación de Edición — conservar lotes existentes
            const idx = productos.findIndex(p => p.codigo === editId);
            if (idx !== -1) {
                const existente = productos[idx];
                existente.nombre = nombre;
                existente.laboratorio = laboratorio || null;
                existente.precioCosto = precioCosto;
                existente.ganancia = ganancia;
                existente.precio = precio;
                existente.stockMinimo = stockMinimo;
                existente.fechaIngreso = fechaIngreso || null;
                existente.infoExtra = infoExtra || null;

                // Si el stock cambió manualmente en la edición, ajustar el primer lote
                if (existente.stock !== stock) {
                    const diff = stock - existente.stock;
                    if (existente.lotes && existente.lotes.length > 0) {
                        existente.lotes[0].stock = Math.max(0, existente.lotes[0].stock + diff);
                    } else {
                        existente.lotes = [{ vencimiento: vencimiento || null, stock: stock }];
                    }
                }

                // Si la fecha de vencimiento cambió, actualizar el primer lote
                if (vencimiento && existente.lotes && existente.lotes.length > 0) {
                    existente.lotes[0].vencimiento = vencimiento;
                }

                this.recalcularDesdeLotes(existente);
                const success = await DB.update('productos', 'codigo', existente.codigo, existente);
                if (success) {
                    UI.showToast('Producto actualizado correctamente');
                }
            }
        } else {
            // Operación de Registro Nuevo
            const duplicado = productos.some(p => p.codigo === codigo);
            if (duplicado) {
                UI.showToast('El código de barras ingresado ya se encuentra registrado', true);
                return;
            }

            const nuevoProducto = {
                codigo,
                nombre,
                laboratorio: laboratorio || null,
                precioCosto,
                ganancia,
                precio,
                stock,
                stockMinimo,
                vencimiento: vencimiento || null,
                fechaIngreso: fechaIngreso || null,
                infoExtra: infoExtra || null,
                lotes: [{ vencimiento: vencimiento || null, stock: stock }]
            };

            const success = await DB.insert('productos', nuevoProducto);
            if (success) {
                UI.showToast('Producto registrado exitosamente');
            }
        }

        UI.closeModal('modal-producto');
        this.render();
        
        // Sincronizar otros módulos inmediatamente
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
    },

    /**
     * Carga los datos de un producto en el modal de edición
     * @param {string} codigo Código del producto
     */
    editar: function (codigo) {
        const productos = DB.get('productos');
        const p = productos.find(prod => prod.codigo === codigo);
        if (!p) return;

        document.getElementById('tit-modal-producto').textContent = 'Editar Datos de Producto';
        document.getElementById('prod-edit-id').value = p.codigo;
        
        const codigoInput = document.getElementById('prod-codigo');
        codigoInput.value = p.codigo;
        codigoInput.readOnly = true; // El código actúa como ID, no se modifica

        document.getElementById('prod-nombre').value = p.nombre;
        document.getElementById('prod-lab').value = p.laboratorio || '';
        document.getElementById('prod-costo').value = p.precioCosto || '';
        document.getElementById('prod-ganancia').value = p.ganancia ? Math.round(p.ganancia) : '';
        document.getElementById('prod-precio').value = p.precio;
        document.getElementById('prod-stock').value = p.stock;
        document.getElementById('prod-stock-minimo').value = p.stockMinimo !== undefined ? p.stockMinimo : 5;
        document.getElementById('prod-vencimiento').value = p.vencimiento || '';
        document.getElementById('prod-ingreso').value = p.fechaIngreso || '';
        document.getElementById('prod-info-extra').value = p.infoExtra || '';

        UI.openModal('modal-producto');
    },

    /**
     * Elimina un producto del catálogo previa confirmación
     * @param {string} codigo Código del producto
     */
    eliminar: async function (codigo) {
        const productos = DB.get('productos');
        const p = productos.find(prod => prod.codigo === codigo);
        if (!p) return;

        if (confirm(`¿Está seguro de que desea eliminar el producto "${p.nombre}" de forma permanente del catálogo?`)) {
            const success = await DB.delete('productos', 'codigo', codigo);
            if (success) {
                UI.showToast('El producto fue eliminado del catálogo');
            }
            this.render();
            
            // Sincronizar otros módulos
            DashboardModule.renderKPIs();
            DashboardModule.renderLowStockAlerts();
        }
    },

    /**
     * Abre el modal de venta rápida cargando la información correspondiente
     * @param {string} codigo Código de producto
     */
    abrirVentaRapida: function (codigo) {
        // Enlazar dinámicamente con el módulo de ventas para reutilizar su lógica
        import('./sales.js').then(module => {
            module.default.abrirVentaRapida(codigo);
        });
    },

    /**
     * Restablece el formulario de nuevo producto
     */
    resetForm: function () {
        document.getElementById('tit-modal-producto').textContent = 'Nuevo Producto';
        document.getElementById('prod-edit-id').value = '';
        
        const codigoInput = document.getElementById('prod-codigo');
        codigoInput.value = '';
        codigoInput.readOnly = false;

        document.getElementById('prod-nombre').value = '';
        document.getElementById('prod-lab').value = '';
        document.getElementById('prod-costo').value = '';
        document.getElementById('prod-ganancia').value = '';
        document.getElementById('prod-precio').value = '';
        document.getElementById('prod-stock').value = '';
        document.getElementById('prod-stock-minimo').value = 5;
        document.getElementById('prod-vencimiento').value = '';
        document.getElementById('prod-ingreso').value = new Date().toISOString().split('T')[0];
        document.getElementById('prod-info-extra').value = '';
    },

    /**
     * Exporta el catálogo actual (aplicando búsquedas/filtros) a formato CSV
     */
    exportarCSV: function () {
        const query = document.getElementById('search-prod')?.value.toLowerCase() || "";
        const stockFilter = document.getElementById('filter-stock-status')?.value || "todos";
        const productos = DB.get('productos');

        const filtrados = productos.filter(p => {
            const matchQuery = p.nombre.toLowerCase().includes(query) ||
                p.codigo.toLowerCase().includes(query) ||
                (p.laboratorio && p.laboratorio.toLowerCase().includes(query));

            const matchStock = stockFilter === "todos" ||
                (stockFilter === "bajo" && p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5)) ||
                (stockFilter === "ok" && p.stock > (p.stockMinimo !== undefined ? p.stockMinimo : 5));

            return matchQuery && matchStock;
        });

        if (filtrados.length === 0) {
            UI.showToast("No hay registros en la tabla para exportar", true);
            return;
        }

        const headers = ["Código de Barras", "Nombre del Producto", "Laboratorio", "Vencimiento", "Stock Actual", "Stock Mínimo Alerta", "Precio Costo", "Precio Venta", "Ganancia %"];
        const rows = filtrados.map(p => [
            p.codigo,
            p.nombre,
            p.laboratorio || "N/A",
            p.vencimiento || (p.lotes && p.lotes.length > 0 ? p.lotes[0].vencimiento : "N/A") || "N/A",
            p.stock,
            p.stockMinimo !== undefined ? p.stockMinimo : 5,
            p.precioCosto || 0,
            p.precio,
            p.ganancia || 0
        ]);

        const hoy = new Date().toISOString().split('T')[0];
        UI.exportToCSV(headers, rows, `inventario-productos-${hoy}.csv`);
    },

    /**
     * Procesa un archivo (CSV o JSON) cargado por la usuaria e importa los productos al sistema y a Supabase
     */
    importarArchivo: function (e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const content = event.target.result;
            try {
                let productosParaImportar = [];

                if (file.name.endsWith('.json')) {
                    const parsed = JSON.parse(content);
                    if (Array.isArray(parsed)) {
                        productosParaImportar = parsed;
                    } else if (parsed && Array.isArray(parsed.productos)) {
                        productosParaImportar = parsed.productos;
                    } else if (parsed && typeof parsed === 'object') {
                        productosParaImportar = [parsed];
                    }
                } else {
                    productosParaImportar = this.parsearCSVProductos(content);
                }

                if (!Array.isArray(productosParaImportar) || productosParaImportar.length === 0) {
                    UI.showToast("No se encontraron registros de productos válidos en el archivo seleccionado", true);
                    e.target.value = '';
                    return;
                }

                let creados = 0;
                let actualizados = 0;
                const productosActuales = DB.get('productos');

                for (const item of productosParaImportar) {
                    const codigo = String(item.codigo || item.codigoBarras || item['código de barras'] || item['código'] || '').trim();
                    const nombre = String(item.nombre || item.nombreProducto || item['nombre del producto'] || '').trim();

                    if (!codigo || !nombre) continue;

                    const precioCosto = parseFloat(item.precioCosto || item.preciocosto || item['precio costo'] || item['costo'] || 0) || 0;
                    const ganancia = parseFloat(item.ganancia || item['ganancia %'] || item['ganancia'] || 0) || 0;
                    const precio = parseFloat(item.precio || item.precioVenta || item['precio venta'] || 0) || 0;
                    const stock = parseInt(item.stock || item.stockActual || item['stock actual'] || item['stock'] || 0) || 0;
                    const stockMinimo = parseInt(item.stockMinimo || item.stockminimo || item['stock mínimo alerta'] || item['stock mínimo'] || 5) || 5;
                    const laboratorio = (item.laboratorio || item['laboratorio'] || '') === 'N/A' ? null : (item.laboratorio || null);
                    const vencimiento = item.vencimiento || item['vencimiento'] || null;

                    const prodObj = {
                        codigo,
                        nombre,
                        laboratorio: laboratorio ? String(laboratorio).trim() : null,
                        precioCosto,
                        ganancia,
                        precio,
                        stock,
                        stockMinimo,
                        vencimiento: vencimiento ? String(vencimiento).trim() : null,
                        fechaIngreso: item.fechaIngreso || item.fechaingreso || new Date().toISOString().split('T')[0],
                        infoExtra: item.infoExtra || item.infoextra || null,
                        lotes: Array.isArray(item.lotes) && item.lotes.length > 0 ? item.lotes : [{ vencimiento: vencimiento ? String(vencimiento).trim() : null, stock }]
                    };

                    const idx = productosActuales.findIndex(p => p.codigo === codigo);
                    if (idx !== -1) {
                        productosActuales[idx] = { ...productosActuales[idx], ...prodObj };
                        actualizados++;
                    } else {
                        productosActuales.push(prodObj);
                        creados++;
                    }
                }

                // Guardar en caché local, localStorage y enviar masivamente a Supabase
                DB.set('productos', productosActuales);

                UI.showToast(`¡Importación exitosa! ${creados} nuevos productos agregados, ${actualizados} actualizados`);
                this.render();

                // Sincronizar módulos de Dashboard
                DashboardModule.renderKPIs();
                DashboardModule.renderLowStockAlerts();

            } catch (err) {
                console.error("Error al importar productos:", err);
                UI.showToast("Ocurrió un error al procesar el archivo de productos", true);
            } finally {
                e.target.value = '';
            }
        };

        reader.readAsText(file);
    },

    /**
     * Convierte texto CSV en una lista de objetos producto
     */
    parsearCSVProductos: function (csvText) {
        const lines = csvText.split(/\r?\n/).filter(l => l.trim() !== '');
        if (lines.length < 2) return [];

        const delimiter = lines[0].includes(';') ? ';' : ',';

        const splitLine = (line) => {
            const result = [];
            let cur = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"' || char === "'") {
                    inQuotes = !inQuotes;
                } else if (char === delimiter && !inQuotes) {
                    result.push(cur.trim().replace(/^["']|["']$/g, ''));
                    cur = '';
                } else {
                    cur += char;
                }
            }
            result.push(cur.trim().replace(/^["']|["']$/g, ''));
            return result;
        };

        const headers = splitLine(lines[0]).map(h => h.toLowerCase());
        const result = [];

        for (let i = 1; i < lines.length; i++) {
            const values = splitLine(lines[i]);
            if (values.length === 0 || (values.length === 1 && values[0] === '')) continue;
            
            const row = {};
            headers.forEach((h, idx) => {
                row[h] = values[idx] !== undefined ? values[idx] : '';
            });

            const codigo = row['código de barras'] || row['codigo de barras'] || row['código'] || row['codigo'] || row['code'] || values[0];
            const nombre = row['nombre del producto'] || row['nombre'] || row['producto'] || values[1];
            const laboratorio = row['laboratorio'] || row['lab'] || values[2];
            const stock = row['stock actual'] || row['stock'] || values[3];
            const stockMinimo = row['stock mínimo alerta'] || row['stock minimo'] || row['stockminimo'] || values[4];
            const precioCosto = row['precio costo'] || row['preciocosto'] || row['costo'] || values[5];
            const precio = row['precio venta'] || row['precio'] || values[6];
            const ganancia = row['ganancia %'] || row['ganancia'] || values[7];
            const vencimiento = row['vencimiento'] || row['fecha vencimiento'] || values[8];

            if (codigo && nombre) {
                result.push({
                    codigo: String(codigo).trim(),
                    nombre: String(nombre).trim(),
                    laboratorio: laboratorio ? String(laboratorio).trim() : null,
                    stock: parseInt(stock) || 0,
                    stockMinimo: parseInt(stockMinimo) || 5,
                    precioCosto: parseFloat(precioCosto) || 0,
                    precio: parseFloat(precio) || 0,
                    ganancia: parseFloat(ganancia) || 0,
                    vencimiento: vencimiento ? String(vencimiento).trim() : null
                });
            }
        }
        return result;
    },

    /**
     * Restablece el formulario de abastecimiento de producto existente
     */
    resetRestockForm: function () {
        document.getElementById('restock-codigo').value = '';
        document.getElementById('restock-vencimiento').value = '';
        document.getElementById('restock-cantidad').value = '';
        document.getElementById('restock-producto-info').style.display = 'none';
        document.getElementById('restock-prod-nombre').textContent = '-';
        document.getElementById('restock-prod-stock').textContent = '0';
    },

    /**
     * Busca y muestra información del producto para abastecer en tiempo real
     */
    buscarParaRestock: function () {
        const codigo = document.getElementById('restock-codigo').value.trim();
        const infoBox = document.getElementById('restock-producto-info');
        const nameLabel = document.getElementById('restock-prod-nombre');
        const stockLabel = document.getElementById('restock-prod-stock');

        if (!codigo) {
            infoBox.style.display = 'none';
            return;
        }

        const p = DB.findProductoByCodigo(codigo);

        if (p) {
            nameLabel.textContent = p.nombre;
            nameLabel.style.color = 'var(--info-light)';
            stockLabel.textContent = p.stock;
            infoBox.style.display = 'block';
        } else {
            nameLabel.textContent = 'Producto NO registrado en el catálogo';
            nameLabel.style.color = 'var(--danger-light)';
            stockLabel.textContent = '0';
            infoBox.style.display = 'block';
        }
    },

    /**
     * Guarda el abastecimiento rápido creando/fusionando lotes por fecha de vencimiento
     */
    guardarRestock: async function () {
        const codigo = document.getElementById('restock-codigo').value.trim();
        const vencimiento = document.getElementById('restock-vencimiento').value;
        const cantidad = parseInt(document.getElementById('restock-cantidad').value) || 0;

        if (!codigo) {
            UI.showToast('Por favor, escanee o ingrese un código de barras', true);
            return;
        }

        const productos = DB.get('productos');
        const idx = DB.findProductoIndexByCodigo(codigo);

        if (idx === -1) {
            UI.showToast(`El código de barras "${codigo}" no corresponde a ningún producto registrado`, true);
            return;
        }

        if (!vencimiento) {
            UI.showToast('Por favor, ingrese una fecha de vencimiento', true);
            return;
        }

        if (cantidad <= 0) {
            UI.showToast('Por favor, ingrese una cantidad a surtir válida y mayor a cero', true);
            return;
        }

        const p = productos[idx];
        const stockAnterior = p.stock;

        // Inicializar lotes si no existen
        if (!p.lotes) {
            p.lotes = [];
            // Si ya tenía stock, crear un lote genérico con el stock actual
            if (p.stock > 0) {
                p.lotes.push({ vencimiento: p.vencimiento || null, stock: p.stock });
            }
        }

        // Buscar si ya existe un lote con la misma fecha de vencimiento
        const loteExistente = p.lotes.find(l => l.vencimiento === vencimiento);
        if (loteExistente) {
            loteExistente.stock += cantidad;
        } else {
            p.lotes.push({ vencimiento: vencimiento, stock: cantidad });
        }

        // Recalcular campos raíz
        this.recalcularDesdeLotes(p);

        const success = await DB.update('productos', 'codigo', p.codigo, p);

        if (success) {
            UI.showToast(`Se surtieron ${cantidad} unidades de "${p.nombre}" (Stock anterior: ${stockAnterior} → Nuevo: ${p.stock})`);
        }
        UI.closeModal('modal-producto-existente');
        
        // Re-renderizar catálogo de productos
        this.render();

        // Sincronizar UI de los demás módulos de inmediato
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
    }
};

export default ProductsModule;

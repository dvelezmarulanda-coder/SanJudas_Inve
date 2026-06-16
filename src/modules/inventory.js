/* Módulo de Control de Inventario y Stock */
import DB from '../database/db.js';
import UI from '../utils/ui.js';
import Icons from '../utils/icons.js';
import DashboardModule from './dashboard.js';
import ProductsModule from './products.js';

const InventoryModule = {
    /**
     * Inicializa el módulo, renderiza el inventario y bindea eventos
     */
    init: function () {
        this.render();
        this.bindEvents();
    },

    /**
     * Bindea eventos correspondientes a la interfaz de inventario
     */
    bindEvents: function () {
        // Buscador interactivo
        const searchInput = document.getElementById('search-inv');
        if (searchInput) {
            searchInput.addEventListener('keyup', () => this.render());
        }

        // Botón confirmar ajuste modal
        const btnConfirmar = document.getElementById('btn-confirmar-ajuste');
        if (btnConfirmar) {
            const nuevoBtn = btnConfirmar.cloneNode(true);
            btnConfirmar.parentNode.replaceChild(nuevoBtn, btnConfirmar);
            nuevoBtn.addEventListener('click', () => this.confirmarAjuste());
        }
    },

    /**
     * Genera el HTML de estado de vencimiento para un lote individual
     * @param {object} lote El objeto de lote { vencimiento, stock }
     * @returns {string} HTML con badge de color
     */
    renderLoteBadge: function (lote) {
        if (!lote.vencimiento) {
            return `<span style="color: var(--neutral-400); font-style: italic; font-size: 15px;">Sin fecha (${lote.stock} uds)</span>`;
        }

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fVenc = new Date(lote.vencimiento + 'T00:00:00');
        fVenc.setHours(0, 0, 0, 0);

        const diffTime = fVenc.getTime() - hoy.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const fechaFormateada = UI.escapeHtml(lote.vencimiento);

        if (diffDays < 0) {
            return `<span class="stock-pill pill-red" style="font-size: 15px; padding: 4px 10px; font-weight: 700; display: inline-block; margin: 2px 0;">🔴 Vencido ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        } else if (diffDays <= 30) {
            return `<span class="stock-pill" style="background-color: var(--secondary-soft); color: var(--secondary); font-size: 15px; padding: 4px 10px; font-weight: 700; border: 1px solid hsl(var(--secondary-h), 80%, 90%); display: inline-block; margin: 2px 0;">⚠️ ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        } else {
            return `<span class="stock-pill pill-green" style="font-size: 15px; padding: 4px 10px; font-weight: 600; display: inline-block; margin: 2px 0;">🟢 ${fechaFormateada} <strong>(${lote.stock})</strong></span>`;
        }
    },

    /**
     * Renderiza la grilla de control de stock
     */
    render: function () {
        const query = document.getElementById('search-inv')?.value.toLowerCase() || "";
        const productos = DB.get('productos');
        const tbody = document.getElementById('tabla-inventario');

        if (!tbody) return;

        // Filtrar productos
        const filtrados = productos.filter(p => {
            return p.nombre.toLowerCase().includes(query) || p.codigo.includes(query);
        });

        if (filtrados.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--neutral-400);">
                No se encontraron productos registrados en inventario.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        filtrados.forEach(p => {
            const isLowStock = p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5);
            const stockBadge = `<span class="stock-pill ${isLowStock ? 'pill-red' : 'pill-green'}">${p.stock} uds</span>`;

            // Generar HTML de vencimientos múltiples
            let fechaVencimientoHtml = '';
            const lotesActivos = (p.lotes || []).filter(l => l.stock > 0);

            if (lotesActivos.length === 0) {
                // Fallback: usar vencimiento raíz
                if (p.vencimiento) {
                    fechaVencimientoHtml = this.renderLoteBadge({ vencimiento: p.vencimiento, stock: p.stock });
                } else {
                    fechaVencimientoHtml = '<span style="color: var(--neutral-400); font-style: italic; font-size: 15px;">Sin fecha</span>';
                }
            } else if (lotesActivos.length === 1) {
                fechaVencimientoHtml = this.renderLoteBadge(lotesActivos[0]);
            } else {
                // Múltiples lotes activos — ordenar por fecha ascendente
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
                <td style="font-weight: 600; color: var(--neutral-900);">${UI.escapeHtml(p.nombre)}</td>
                <td>${fechaVencimientoHtml}</td>
                <td><span style="font-size: 15px; color: var(--neutral-600); font-weight: 500;">${p.fechaIngreso ? UI.escapeHtml(p.fechaIngreso) : '-'}</span></td>
                <td>${stockBadge}</td>
                <td style="text-align: right;">
                    <div style="display: flex; gap: 6px; justify-content: flex-end;">
                        <button class="btn btn-blue btn-editar-inv" data-code="${p.codigo}" style="padding: 6px 12px; min-height: 32px; font-size: 12px;" title="Editar producto">
                            ${Icons.get('edit')} Editar
                        </button>
                        <button class="btn btn-red btn-eliminar-inv" data-code="${p.codigo}" style="padding: 6px 12px; min-height: 32px; font-size: 12px;" title="Eliminar producto">
                            ${Icons.get('trash')} Eliminar
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Bindeo dinámico de botones de acciones dentro de la tabla
        this.bindCardActionButtons();
    },

    /**
     * Vincula listeners de clic a los botones interactivos dentro de la tabla de inventario
     */
    bindCardActionButtons: function () {
        // Botones Editar
        document.querySelectorAll('#tabla-inventario .btn-editar-inv').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-code');
                ProductsModule.editar(code);
            });
        });

        // Botones Eliminar
        document.querySelectorAll('#tabla-inventario .btn-eliminar-inv').forEach(btn => {
            btn.addEventListener('click', () => {
                const code = btn.getAttribute('data-code');
                ProductsModule.eliminar(code);
            });
        });
    },

    /**
     * Realiza un ajuste de stock de una unidad rápidamente (+1 / -1)
     * Aplica lógica FEFO para restar (descuenta del lote que vence primero)
     * @param {string} codigo Código de barras del producto
     * @param {number} delta Variación (+1 o -1)
     */
    ajusteRapido: function (codigo, delta) {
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

        // Recalcular campos raíz
        if (typeof ProductsModule.recalcularDesdeLotes === 'function') {
            ProductsModule.recalcularDesdeLotes(p);
        } else {
            p.stock = nuevoStock;
        }

        DB.set('productos', productos);
        UI.showToast(`Stock de "${p.nombre}" modificado a ${p.stock} unidades`);
        
        this.render();
        
        // Sincronizar UI de los demás módulos de inmediato
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
        ProductsModule.render();
    },

    /**
     * Abre el modal de ajuste fino de inventario cargando los datos
     * @param {string} codigo Código de barras del producto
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
    },

    /**
     * Procesa y guarda el ajuste fino ingresado en el modal
     * Aplica FEFO para restas, suma al último lote para adiciones
     */
    confirmarAjuste: function () {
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
                // Sumar al último lote
                const ultimoLote = p.lotes[p.lotes.length - 1];
                ultimoLote.stock += cant;
            } else {
                // Restar usando FEFO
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

        // Recalcular campos raíz
        if (typeof ProductsModule.recalcularDesdeLotes === 'function') {
            ProductsModule.recalcularDesdeLotes(p);
        } else {
            p.stock = nuevoStock;
        }

        DB.set('productos', productos);
        
        UI.showToast(`Stock de "${p.nombre}" modificado de ${stockAnterior} a ${p.stock} por motivo: ${motivo}`);
        UI.closeModal('modal-ajuste');
        
        this.render();
        
        // Sincronizar otros módulos
        DashboardModule.renderKPIs();
        DashboardModule.renderLowStockAlerts();
        ProductsModule.render();
    }
};

export default InventoryModule;

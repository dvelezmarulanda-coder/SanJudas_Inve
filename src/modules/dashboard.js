/* Módulo de Dashboard Analítico */
import DB from '../database/db.js';
import UI from '../utils/ui.js';

const DashboardModule = {
    /**
     * Inicializa y renderiza los componentes del panel de control
     */
    init: function () {
        this.renderKPIs();
        this.renderActivity();
        this.renderExpenses();
        this.renderLowStockAlerts();
        this.renderMonthlyComparison();
        this.renderTopSellingProducts();
        this.bindEvents();
    },

    /**
     * Vincula los listeners de eventos para los botones del Dashboard y copias de seguridad
     */
    bindEvents: function () {
        // Botón Respaldar Datos (Exportar)
        const btnExport = document.getElementById('btn-backup-export');
        if (btnExport) {
            const nuevoBtn = btnExport.cloneNode(true);
            btnExport.parentNode.replaceChild(nuevoBtn, btnExport);
            nuevoBtn.addEventListener('click', () => this.exportarBackup());
        }

        // Botón Restaurar Copia (Importar)
        const btnImport = document.getElementById('btn-backup-import');
        if (btnImport) {
            const nuevoBtn = btnImport.cloneNode(true);
            btnImport.parentNode.replaceChild(nuevoBtn, btnImport);
            nuevoBtn.addEventListener('click', () => {
                document.getElementById('input-backup-file')?.click();
            });
        }

        // Input de archivo oculto
        const inputFile = document.getElementById('input-backup-file');
        if (inputFile) {
            const nuevoInput = inputFile.cloneNode(true);
            inputFile.parentNode.replaceChild(nuevoInput, inputFile);
            nuevoInput.addEventListener('change', (e) => this.importarBackup(e));
        }

        // Botón Registrar Gasto
        const btnNuevoGasto = document.getElementById('btn-nuevo-gasto');
        if (btnNuevoGasto) {
            const nuevoBtn = btnNuevoGasto.cloneNode(true);
            btnNuevoGasto.parentNode.replaceChild(nuevoBtn, btnNuevoGasto);
            nuevoBtn.addEventListener('click', () => {
                document.getElementById('gasto-concepto').value = '';
                document.getElementById('gasto-categoria').value = 'Otros Gastos';
                document.getElementById('gasto-monto').value = '';
                document.getElementById('gasto-metodo').value = 'Efectivo';
                UI.openModal('modal-gasto');
            });
        }

        // Botón Guardar Gasto (dentro del modal)
        const btnGuardarGasto = document.getElementById('btn-guardar-gasto');
        if (btnGuardarGasto) {
            const nuevoBtn = btnGuardarGasto.cloneNode(true);
            btnGuardarGasto.parentNode.replaceChild(nuevoBtn, btnGuardarGasto);
            nuevoBtn.addEventListener('click', async () => await this.guardarGasto());
        }
    },

    /**
     * Reúne todas las colecciones del LocalStorage y las descarga en un archivo .json
     */
    exportarBackup: function () {
        try {
            const productos = DB.get('productos');
            const proveedores = DB.get('proveedores');
            const ventas = DB.get('ventas');

            const backupData = {
                sistema: "San Judas v1.5 Pro",
                fechaExportacion: new Date().toISOString(),
                productos,
                proveedores,
                ventas
            };

            const jsonString = JSON.stringify(backupData, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            
            const fechaStr = new Date().toISOString().split('T')[0];
            const a = document.createElement('a');
            a.href = url;
            a.download = `copia_seguridad_sanjudas_${fechaStr}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            UI.showToast("Copia de seguridad descargada correctamente");
        } catch (err) {
            console.error("Error al exportar copia de seguridad:", err);
            UI.showToast("Error al exportar los datos", true);
        }
    },

    /**
     * Lee un archivo .json o .csv y restaura las colecciones en la base de datos y Supabase
     */
    importarBackup: function (e) {
        const file = e.target.files[0];
        if (!file) return;

        if (!confirm("¿Está seguro de que desea importar esta copia de seguridad? Se integrarán los datos con la base de datos en la nube.")) {
            e.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const content = event.target.result;
                if (file.name.endsWith('.json')) {
                    const data = JSON.parse(content);
                    let count = 0;
                    if (Array.isArray(data.productos) && data.productos.length > 0) {
                        DB.set('productos', data.productos);
                        count += data.productos.length;
                    }
                    if (Array.isArray(data.proveedores) && data.proveedores.length > 0) {
                        DB.set('proveedores', data.proveedores);
                        count += data.proveedores.length;
                    }
                    if (Array.isArray(data.ventas) && data.ventas.length > 0) {
                        DB.set('ventas', data.ventas);
                        count += data.ventas.length;
                    }
                    if (Array.isArray(data.gastos) && data.gastos.length > 0) {
                        DB.set('gastos', data.gastos);
                        count += data.gastos.length;
                    }
                    UI.showToast(`Copia de seguridad restaurada con éxito (${count} registros cargados)`);
                } else {
                    // Tratar como CSV de productos
                    import('./products.js').then(module => {
                        module.default.importarArchivo(e);
                    });
                    return;
                }

                this.init();
            } catch (err) {
                console.error("Error importando copia de seguridad:", err);
                UI.showToast("Error al procesar la copia de seguridad. Verifique el formato.", true);
            } finally {
                e.target.value = '';
            }
        };

        reader.readAsText(file);
    },

    /**
     * Calcula y muestra los indicadores clave de rendimiento (KPIs)
     * Incluye métricas financieras: Inversión de Hoy, Gastos de Hoy y Ganancia Neta
     */
    renderKPIs: function () {
        const productos = DB.get('productos');
        const proveedores = DB.get('proveedores');
        const ventas = DB.get('ventas');
        const gastos = DB.get('gastos');

        // Filtrar ventas y gastos del día de hoy (con validación de tipos para evitar crashes)
        const hoy = new Date().toISOString().split('T')[0];
        const ventasHoy = ventas.filter(v => v && typeof v.fecha === 'string' && v.fecha.indexOf(hoy) === 0);
        const gastosHoy = gastos.filter(g => g && typeof g.fecha === 'string' && g.fecha === hoy);

        // Calcular total vendido hoy
        const totalVendidoHoy = ventasHoy.reduce((sum, v) => sum + (v.total || 0), 0);

        // Calcular total gastado hoy
        const totalGastosHoy = gastosHoy.reduce((sum, g) => sum + (g.monto || 0), 0);

        // Calcular inversión (costo) de las ventas de hoy
        let inversionHoy = 0;
        ventasHoy.forEach(v => {
            if (v.items) {
                v.items.forEach(item => {
                    inversionHoy += (item.precioCosto || 0) * (item.cantidad || 1);
                });
            }
        });

        // Ganancia neta de hoy (Fórmula: Ventas - Costo de Productos - Gastos del Día)
        const gananciaHoy = totalVendidoHoy - inversionHoy - totalGastosHoy;
        const margenHoy = totalVendidoHoy > 0 ? ((gananciaHoy / totalVendidoHoy) * 100).toFixed(1) : 0;

        // Calcular cantidad de productos con stock bajo (según stockMinimo individual)
        const totalStockBajo = productos.filter(p => p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5)).length;

        // Renderizar en UI
        const ventasHoyEl = document.getElementById('kpi-ventas-hoy');
        const transaccionesHoyEl = document.getElementById('kpi-transacciones-hoy');
        const totalProductosEl = document.getElementById('kpi-total-productos');
        const stockBajoEl = document.getElementById('kpi-stock-bajo');
        const totalProveedoresEl = document.getElementById('kpi-total-proveedores');
        const kpiAlertasStockCard = document.getElementById('kpi-alertas-stock-card');

        // KPIs financieros
        const inversionHoyEl = document.getElementById('kpi-inversion-hoy');
        const gastosHoyEl = document.getElementById('kpi-gastos-hoy');
        const cantGastosHoyEl = document.getElementById('kpi-cant-gastos-hoy');
        const gananciaHoyEl = document.getElementById('kpi-ganancia-hoy');
        const margenHoyEl = document.getElementById('kpi-margen-hoy');

        if (ventasHoyEl) ventasHoyEl.textContent = UI.formatCurrency(totalVendidoHoy);
        if (transaccionesHoyEl) transaccionesHoyEl.textContent = `${ventasHoy.length} transacciones`;
        if (totalProductosEl) totalProductosEl.textContent = productos.length;
        if (stockBajoEl) stockBajoEl.textContent = totalStockBajo;
        if (totalProveedoresEl) totalProveedoresEl.textContent = proveedores.length;

        // Renderizar KPIs financieros
        if (inversionHoyEl) inversionHoyEl.textContent = UI.formatCurrency(inversionHoy);
        if (gastosHoyEl) gastosHoyEl.textContent = UI.formatCurrency(totalGastosHoy);
        if (cantGastosHoyEl) cantGastosHoyEl.textContent = `${gastosHoy.length} egresos registrados`;
        if (gananciaHoyEl) gananciaHoyEl.textContent = UI.formatCurrency(gananciaHoy);
        if (margenHoyEl) margenHoyEl.textContent = `Margen: ${margenHoy}%`;

        // Estilos condicionales según alertas de stock
        if (kpiAlertasStockCard) {
            if (totalStockBajo > 0) {
                kpiAlertasStockCard.style.borderColor = 'var(--danger-light)';
                kpiAlertasStockCard.style.backgroundColor = 'var(--danger-soft)';
            } else {
                kpiAlertasStockCard.style.borderColor = 'var(--neutral-200)';
                kpiAlertasStockCard.style.backgroundColor = 'white';
            }
        }

        // Alerta en la barra superior global
        const globalAlertEl = document.getElementById('global-stock-alert');
        const globalAlertTextEl = document.getElementById('stock-alert-text');
        
        if (globalAlertEl && globalAlertTextEl) {
            if (totalStockBajo > 0) {
                globalAlertTextEl.textContent = `${totalStockBajo} Alertas de stock crítico`;
                globalAlertEl.style.display = 'flex';
            } else {
                globalAlertEl.style.display = 'none';
            }
        }
    },

    /**
     * Renderiza la tabla de actividad de ventas reciente del día de hoy
     */
    renderActivity: function () {
        const ventas = DB.get('ventas');
        const hoy = new Date().toISOString().split('T')[0];
        
        // Ventas de hoy ordenadas de la más reciente a la más antigua (con validación de tipos para evitar crashes)
        const ventasHoy = ventas
            .filter(v => v && typeof v.fecha === 'string' && v.fecha.indexOf(hoy) === 0)
            .reverse();

        const tbody = document.getElementById('dashboard-recent-sales');
        if (!tbody) return;

        if (ventasHoy.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color: var(--neutral-400); padding: 20px;">
                No se han registrado transacciones el día de hoy.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        ventasHoy.forEach(v => {
            const hora = UI.formatTime(v.fecha);
            
            // Listado abreviado de los productos comprados
            const nombresProductos = v.items
                .map(item => `${item.cantidad}x ${item.nombre}`)
                .join(', ');

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight: 600;">${hora}</td>
                <td style="font-weight: 700; color: var(--accent-light);">${UI.formatCurrency(v.total)}</td>
                <td><span class="stock-pill pill-green" style="background-color: var(--neutral-100); color: var(--neutral-650);">${v.metodo}</span></td>
                <td style="max-width: 320px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${UI.escapeHtml(nombresProductos)}">
                    ${UI.escapeHtml(nombresProductos)}
                </td>
            `;
            tbody.appendChild(tr);
        });
    },

    /**
     * Renderiza la lista lateral de productos con stock bajo en el dashboard
     */
    renderLowStockAlerts: function () {
        const productos = DB.get('productos');
        const lowStockList = document.getElementById('dashboard-low-stock-list');
        if (!lowStockList) return;

        // Filtrar productos críticos (basado en stockMinimo de cada producto)
        const criticos = productos.filter(p => p.stock <= (p.stockMinimo !== undefined ? p.stockMinimo : 5));

        if (criticos.length === 0) {
            lowStockList.innerHTML = `
                <div style="text-align: center; padding: 20px 16px; color: var(--accent-light); background-color: var(--accent-soft); border-radius: var(--radius-sm); border: 1px solid hsl(var(--accent-h), 50%, 88%);">
                    <p style="font-weight: 700; font-size: 13.5px; margin-bottom: 4px;">¡Excelente control!</p>
                    <p style="font-size: 12px; opacity: 0.85;">Todos los productos tienen existencias suficientes.</p>
                </div>
            `;
            return;
        }

        // Renderizar los productos ordenados de menor a mayor existencias
        lowStockList.innerHTML = "";
        criticos
            .sort((a, b) => a.stock - b.stock)
            .forEach(p => {
                const item = document.createElement('div');
                item.className = "low-stock-item";
                
                // Variación de color si es stock cero (crítico absoluto)
                if (p.stock === 0) {
                    item.style.backgroundColor = "hsl(0, 100%, 95%)";
                    item.style.borderColor = "hsl(0, 80%, 90%)";
                }

                item.innerHTML = `
                    <div class="low-stock-item-info">
                        <strong>${UI.escapeHtml(p.nombre)}</strong>
                        <span>Cod: ${UI.escapeHtml(p.codigo)} | Lab: ${UI.escapeHtml(p.laboratorio || 'N/A')}</span>
                    </div>
                    <span class="low-stock-badge" style="background-color: ${p.stock === 0 ? 'var(--danger-light)' : '#ea580c'}">
                        ${p.stock === 0 ? 'Agotado' : `${p.stock} uds`}
                    </span>
                `;
                lowStockList.appendChild(item);
            });
    },

    /**
     * Renderiza la tabla de egresos / gastos del día de hoy
     */
    renderExpenses: function () {
        const gastos = DB.get('gastos');
        const hoy = new Date().toISOString().split('T')[0];
        
        // Egresos de hoy ordenados del más reciente al más antiguo (con validación de tipos para evitar crashes)
        const gastosHoy = gastos
            .filter(g => g && typeof g.fecha === 'string' && g.fecha === hoy)
            .reverse();

        const tbody = document.getElementById('dashboard-recent-expenses');
        if (!tbody) return;

        if (gastosHoy.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--neutral-400); padding: 20px;">
                No se han registrado egresos o gastos el día de hoy.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        gastosHoy.forEach(g => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight: 600;">${g.hora}</td>
                <td style="font-weight: 500; color: var(--neutral-800); max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${UI.escapeHtml(g.concepto)}">
                    ${UI.escapeHtml(g.concepto)}
                </td>
                <td><span class="stock-pill pill-orange" style="font-size: 12px; font-weight: 600;">${g.categoria}</span></td>
                <td><span class="stock-pill" style="background-color: var(--neutral-100); color: var(--neutral-650); font-size: 12px;">${g.metodo}</span></td>
                <td style="font-weight: 700; color: var(--danger-light); text-align: right;">${UI.formatCurrency(g.monto)}</td>
                <td style="text-align: right;">
                    <button class="btn-text btn-text-red btn-eliminar-gasto" data-id="${g.id}" style="padding: 4px 8px; font-size: 12px;" title="Eliminar Registro de Gasto">
                        🗑️ Eliminar
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Vincular los eventos de eliminar
        tbody.querySelectorAll('.btn-eliminar-gasto').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = btn.getAttribute('data-id');
                this.eliminarGasto(id);
            });
        });
    },

    /**
     * Guarda el nuevo gasto tras validar sus campos
     */
    guardarGasto: async function () {
        const conceptoEl = document.getElementById('gasto-concepto');
        const categoriaEl = document.getElementById('gasto-categoria');
        const montoEl = document.getElementById('gasto-monto');
        const metodoEl = document.getElementById('gasto-metodo');

        const concepto = conceptoEl.value.trim();
        const categoria = categoriaEl.value;
        const monto = parseFloat(montoEl.value);
        const metodo = metodoEl.value;

        // Validaciones
        if (!concepto) {
            UI.showToast("El concepto o descripción es obligatorio", true);
            conceptoEl.focus();
            return;
        }

        if (isNaN(monto) || monto <= 0) {
            UI.showToast("El monto debe ser un número mayor a cero", true);
            montoEl.focus();
            return;
        }

        // Obtener fecha y hora actual en la zona horaria local
        const ahora = new Date();
        const fecha = ahora.toISOString().split('T')[0];
        const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;

        const nuevoGasto = {
            id: `G-${Date.now()}`,
            fecha,
            hora,
            concepto,
            categoria,
            monto,
            metodo
        };

        const success = await DB.insert('gastos', nuevoGasto);

        if (success) {
            UI.closeModal('modal-gasto');
            UI.showToast("Gasto registrado exitosamente");
            this.init(); // Refrescar el Dashboard para recalcular KPIs
        }
    },

    /**
     * Elimina un registro de gasto tras confirmación de seguridad
     * @param {string} id ID del gasto
     */
    eliminarGasto: async function (id) {
        const gastos = DB.get('gastos');
        const gasto = gastos.find(g => g.id === id);
        if (!gasto) return;

        const msg = `¿Está seguro de eliminar el registro de gasto "${gasto.concepto}" por valor de ${UI.formatCurrency(gasto.monto)}?\n\n` +
                    `Esta acción recalculará los KPI de caja de forma inmediata.`;

        if (confirm(msg)) {
            const success = await DB.delete('gastos', 'id', id);
            if (success) {
                UI.showToast("Registro de gasto eliminado exitosamente");
                this.init(); // Refrescar todo el dashboard
            }
        }
    },

    /**
     * Calcula e inyecta la comparativa de ventas mensual (Mes Actual vs Mes Anterior)
     */
    renderMonthlyComparison: function () {
        const container = document.getElementById('chart-mensual-container');
        if (!container) return;

        const ventas = DB.get('ventas');

        // Mes actual (formato YYYY-MM)
        const hoy = new Date();
        const mesActualStr = hoy.toISOString().substring(0, 7);

        // Mes anterior (formato YYYY-MM)
        const d = new Date();
        d.setMonth(d.getMonth() - 1);
        const mesAnteriorStr = d.toISOString().substring(0, 7);

        // Ventas de cada mes
        const ventasMesActual = ventas.filter(v => v && typeof v.fecha === 'string' && v.fecha.startsWith(mesActualStr));
        const ventasMesAnterior = ventas.filter(v => v && typeof v.fecha === 'string' && v.fecha.startsWith(mesAnteriorStr));

        // Calcular montos totales
        const totalMesActual = ventasMesActual.reduce((sum, v) => sum + (v.total || 0), 0);
        const totalMesAnterior = ventasMesAnterior.reduce((sum, v) => sum + (v.total || 0), 0);

        // Alturas proporcionales para el gráfico
        const maxVal = Math.max(totalMesActual, totalMesAnterior, 1);
        const heightMesAnterior = ((totalMesAnterior / maxVal) * 100).toFixed(0);
        const heightMesActual = ((totalMesActual / maxVal) * 100).toFixed(0);

        // Nombres legibles para los meses
        const nombreMesActual = hoy.toLocaleDateString('es-ES', { month: 'short' }).toUpperCase();
        const nombreMesAnterior = d.toLocaleDateString('es-ES', { month: 'short' }).toUpperCase();

        container.innerHTML = `
            <div class="bar-chart-vertical">
                <div class="chart-y-axis">
                    <span>${UI.formatCurrency(maxVal)}</span>
                    <span>${UI.formatCurrency(maxVal / 2)}</span>
                    <span>$0.00</span>
                </div>
                <div class="bars-container">
                    <!-- Barra Mes Anterior -->
                    <div class="bar-wrapper">
                        <div class="bar bar-secondary" style="height: ${heightMesAnterior}%;">
                            <span class="bar-tooltip">Total: ${UI.formatCurrency(totalMesAnterior)}</span>
                        </div>
                        <span class="bar-label">${nombreMesAnterior}</span>
                        <span class="bar-value">${UI.formatCurrency(totalMesAnterior)}</span>
                    </div>
                    <!-- Barra Mes Actual -->
                    <div class="bar-wrapper">
                        <div class="bar bar-primary" style="height: ${heightMesActual}%;">
                            <span class="bar-tooltip">Total: ${UI.formatCurrency(totalMesActual)}</span>
                        </div>
                        <span class="bar-label">${nombreMesActual} (Hoy)</span>
                        <span class="bar-value" style="font-weight: 700; color: var(--primary);">${UI.formatCurrency(totalMesActual)}</span>
                    </div>
                </div>
            </div>
        `;
    },

    /**
     * Calcula e inyecta la lista/gráfico de los 5 productos más vendidos
     */
    renderTopSellingProducts: function () {
        const container = document.getElementById('chart-productos-container');
        if (!container) return;

        const ventas = DB.get('ventas');

        // Agrupar cantidades vendidas por nombre de producto
        const productSales = {};
        ventas.forEach(v => {
            if (v.items) {
                v.items.forEach(item => {
                    if (item.nombre) {
                        productSales[item.nombre] = (productSales[item.nombre] || 0) + (item.cantidad || 0);
                    }
                });
            }
        });

        // Ordenar descendentemente y tomar los mejores 5
        const topProducts = Object.entries(productSales)
            .map(([name, qty]) => ({ name, qty }))
            .sort((a, b) => b.qty - a.qty)
            .slice(0, 5);

        if (topProducts.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; color: var(--neutral-400); padding: 40px 10px;">
                    No se registran ventas acumuladas en el sistema para realizar el gráfico.
                </div>
            `;
            return;
        }

        const maxQty = Math.max(...topProducts.map(p => p.qty), 1);

        let html = '<div class="horizontal-bars-container">';
        topProducts.forEach((p, idx) => {
            const pct = ((p.qty / maxQty) * 100).toFixed(0);
            html += `
                <div class="horizontal-bar-row">
                    <div class="horizontal-bar-info">
                        <div>
                            <span class="product-rank">#${idx + 1}</span>
                            <span class="product-name" title="${UI.escapeHtml(p.name)}">${UI.escapeHtml(p.name)}</span>
                        </div>
                        <span class="product-qty">${p.qty} uds</span>
                    </div>
                    <div class="horizontal-bar-track">
                        <div class="horizontal-bar-fill fill-gradient-${idx + 1}" style="width: ${pct}%;"></div>
                    </div>
                </div>
            `;
        });
        html += '</div>';

        container.innerHTML = html;
    }
};

export default DashboardModule;

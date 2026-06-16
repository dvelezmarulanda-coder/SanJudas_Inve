/* Módulo de Directorio de Proveedores */
import DB from '../database/db.js';
import UI from '../utils/ui.js';
import Icons from '../utils/icons.js';
import DashboardModule from './dashboard.js';
import ProductsModule from './products.js';

const ProvidersModule = {
    /**
     * Inicializa el módulo, vincula eventos y renderiza la lista de proveedores
     */
    init: function () {
        this.render();
        this.bindEvents();
    },

    /**
     * Vincula los listeners de eventos para la interfaz de proveedores
     */
    bindEvents: function () {
        // Buscador interactivo
        const searchInput = document.getElementById('search-prov');
        if (searchInput) {
            searchInput.addEventListener('keyup', () => this.render());
        }

        // Botón abrir modal nuevo proveedor
        const btnNuevo = document.getElementById('btn-nuevo-proveedor');
        if (btnNuevo) {
            btnNuevo.addEventListener('click', () => {
                this.resetForm();
                UI.openModal('modal-proveedor');
            });
        }

        // Botón guardar proveedor
        const btnGuardar = document.getElementById('btn-guardar-proveedor');
        if (btnGuardar) {
            const nuevoBtn = btnGuardar.cloneNode(true);
            btnGuardar.parentNode.replaceChild(nuevoBtn, btnGuardar);
            nuevoBtn.addEventListener('click', async () => await this.guardar());
        }
    },

    /**
     * Renderiza la tabla de proveedores aplicando la búsqueda activa
     */
    render: function () {
        const query = document.getElementById('search-prov')?.value.toLowerCase() || "";
        const proveedores = DB.get('proveedores');
        const tbody = document.getElementById('tabla-proveedores');

        if (!tbody) return;

        // Filtrar proveedores
        const filtrados = proveedores.filter(p => {
            return p.nombre.toLowerCase().includes(query) ||
                (p.telefono && p.telefono.includes(query)) ||
                (p.laboratorio && p.laboratorio.toLowerCase().includes(query)) ||
                (p.correo && p.correo.toLowerCase().includes(query));
        });

        if (filtrados.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 40px; color: var(--neutral-400);">
                No se encontraron proveedores registrados en el directorio.
                Haga clic en "+ Nuevo Proveedor" para comenzar.
            </td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        filtrados.forEach(p => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-weight: 600; color: var(--neutral-900); font-size: 14px;">
                    ${UI.escapeHtml(p.nombre)}
                    ${p.opcional ? `<div style="font-size: 12.5px; font-weight: 400; color: var(--neutral-500); margin-top: 4px; font-style: italic; line-height: 1.3;">📝 ${UI.escapeHtml(p.opcional)}</div>` : ''}
                </td>
                <td style="font-size: 14px;">${UI.escapeHtml(p.telefono || '-')}</td>
                <td style="font-weight: 500; font-size: 14px;">${UI.escapeHtml(p.laboratorio || '-')}</td>
                <td style="font-size: 14px; font-weight: 500; color: var(--neutral-700);">${UI.escapeHtml(p.banco || '-')}</td>
                <td style="font-family: monospace; font-size: 14px; font-weight: 600; color: var(--neutral-850);">${UI.escapeHtml(p.cuenta || '-')}</td>
                <td style="font-size: 14px;"><a href="mailto:${p.correo}" style="color: var(--info-light); text-decoration: none;">${UI.escapeHtml(p.correo || '-')}</a></td>
                <td style="text-align: right;">
                    <div style="display: flex; gap: 6px; justify-content: flex-end;">
                        <button class="btn btn-blue btn-editar-prov" data-id="${p.id}" style="padding: 6px 10px; min-height: 30px; font-size: 12px;" title="Editar datos">
                            ${Icons.get('edit')} Editar
                        </button>
                        <button class="btn btn-red btn-eliminar-prov" data-id="${p.id}" style="padding: 6px 10px; min-height: 30px; font-size: 12px;" title="Eliminar proveedor">
                            ${Icons.get('trash')} Eliminar
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Bindeo dinámico de botones de acción en la tabla de proveedores
        this.bindTableActionButtons();
    },

    /**
     * Bindea eventos de clic a los botones interactivos inyectados dinámicamente
     */
    bindTableActionButtons: function () {
        // Botones Editar
        document.querySelectorAll('#tabla-proveedores .btn-blue').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                this.editar(id);
            });
        });

        // Botones Eliminar
        document.querySelectorAll('#tabla-proveedores .btn-red').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.getAttribute('data-id');
                await this.eliminar(id);
            });
        });
    },

    /**
     * Guarda o actualiza un proveedor en localStorage
     */
    guardar: async function () {
        const proveedores = DB.get('proveedores');
        const editId = document.getElementById('prov-edit-id').value;
        const nombre = document.getElementById('prov-nombre').value.trim();
        const telefono = document.getElementById('prov-tel').value.trim();
        const laboratorio = document.getElementById('prov-lab').value.trim();
        const banco = document.getElementById('prov-banco').value.trim();
        const cuenta = document.getElementById('prov-cuenta').value.trim();
        const correo = document.getElementById('prov-correo').value.trim();
        const opcional = document.getElementById('prov-opcional').value.trim();

        // Validaciones
        if (!nombre) {
            UI.showToast('El nombre de la empresa o persona es de carácter obligatorio (*)', true);
            return;
        }

        const nuevoProveedor = {
            id: editId ? parseInt(editId) : Date.now(),
            nombre,
            telefono: telefono || null,
            laboratorio: laboratorio || null,
            banco: banco || null,
            cuenta: cuenta || null,
            correo: correo || null,
            opcional: opcional || null
        };

        if (editId) {
            // Editar proveedor
            const idx = proveedores.findIndex(p => p.id === parseInt(editId));
            if (idx !== -1) {
                const success = await DB.update('proveedores', 'id', parseInt(editId), nuevoProveedor);
                if (success) UI.showToast('Proveedor actualizado exitosamente');
            }
        } else {
            // Crear proveedor
            const success = await DB.insert('proveedores', nuevoProveedor);
            if (success) UI.showToast('Proveedor registrado correctamente en el directorio');
        }

        UI.closeModal('modal-proveedor');
        this.render();
        
        // Sincronizar catálogo de productos y dashboard de forma inmediata
        ProductsModule.cargarSelectProveedores();
        DashboardModule.renderKPIs();
    },

    /**
     * Carga la información de un proveedor en el modal de edición
     * @param {string} id ID del proveedor
     */
    editar: function (id) {
        const proveedores = DB.get('proveedores');
        const p = proveedores.find(prov => prov.id === parseInt(id));
        if (!p) return;

        document.getElementById('tit-modal-proveedor').textContent = 'Editar Datos de Proveedor';
        document.getElementById('prov-edit-id').value = p.id;
        document.getElementById('prov-nombre').value = p.nombre;
        document.getElementById('prov-tel').value = p.telefono || '';
        document.getElementById('prov-lab').value = p.laboratorio || '';
        document.getElementById('prov-banco').value = p.banco || '';
        document.getElementById('prov-cuenta').value = p.cuenta || '';
        document.getElementById('prov-correo').value = p.correo || '';
        document.getElementById('prov-opcional').value = p.opcional || '';

        UI.openModal('modal-proveedor');
    },

    /**
     * Elimina un proveedor del directorio previa confirmación
     * @param {string} id ID del proveedor
     */
    eliminar: async function (id) {
        const proveedores = DB.get('proveedores');
        const p = proveedores.find(prov => prov.id === parseInt(id));
        if (!p) return;

        if (confirm(`¿Está completamente seguro de eliminar el proveedor "${p.nombre}"? Esto no eliminará los productos asociados en catálogo, pero quedarán sin proveedor asignado.`)) {
            const success = await DB.delete('proveedores', 'id', parseInt(id));
            if (success) {
                UI.showToast('El proveedor fue eliminado del directorio');
            }
            this.render();

            // Sincronizar selectores en productos y dashboard
            ProductsModule.cargarSelectProveedores();
            DashboardModule.renderKPIs();
        }
    },

    /**
     * Resetea los campos del formulario de proveedor
     */
    resetForm: function () {
        document.getElementById('tit-modal-proveedor').textContent = 'Nuevo Proveedor';
        document.getElementById('prov-edit-id').value = '';
        document.getElementById('prov-nombre').value = '';
        document.getElementById('prov-tel').value = '';
        document.getElementById('prov-lab').value = '';
        document.getElementById('prov-banco').value = '';
        document.getElementById('prov-cuenta').value = '';
        document.getElementById('prov-correo').value = '';
        document.getElementById('prov-opcional').value = '';
    }
};

export default ProvidersModule;

/* Utilidades de Interfaz de Usuario (UI Helper) */
import Icons from './icons.js';

const UI = {
    /**
     * Muestra una ventana modal agregando la clase 'open'
     * @param {string} id ID del modal
     */
    openModal: function (id) {
        const modal = document.getElementById(id);
        if (modal) {
            modal.classList.add('open');
            // Auto focus en el primer input dentro del modal si existe
            const firstInput = modal.querySelector('input:not([type="hidden"]), select');
            if (firstInput) {
                setTimeout(() => firstInput.focus(), 150);
            }
        }
    },

    /**
     * Cierra una ventana modal removiendo la clase 'open'
     * @param {string} id ID del modal
     */
    closeModal: function (id) {
        const modal = document.getElementById(id);
        if (modal) {
            modal.classList.remove('open');
        }
    },

    /**
     * Inicializa listeners generales para cerrar modales al hacer clic fuera o en botones marcados
     */
    initModalListeners: function () {
        // Cerrar al hacer clic fuera
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.closeModal(modal.id);
                }
            });
        });

        // Cerrar con elementos data-close
        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.getAttribute('data-close');
                this.closeModal(targetId);
            });
        });
    },

    /**
     * Muestra una notificación visual en la esquina superior derecha
     * @param {string} message Mensaje de la notificación
     * @param {boolean} isError true para indicar alerta de error, false para éxito
     */
    showToast: function (message, isError = false) {
        const toast = document.getElementById('toast');
        const msgEl = document.getElementById('toast-msg');
        const iconEl = document.getElementById('toast-icon');

        if (toast && msgEl && iconEl) {
            msgEl.textContent = message;
            
            // Icono dinámico según el tipo
            iconEl.innerHTML = Icons.get(isError ? 'alert' : 'check');
            
            if (isError) {
                toast.classList.add('error');
            } else {
                toast.classList.remove('error');
            }

            toast.classList.add('show');

            // Limpia el temporizador si ya existía para evitar solapamientos
            if (window.toastTimeout) {
                clearTimeout(window.toastTimeout);
            }

            window.toastTimeout = setTimeout(() => {
                toast.classList.remove('show');
            }, 3500);
        }
    },

    /**
     * Escapa caracteres especiales de HTML para prevenir inyecciones XSS
     * @param {string} text Texto a escapar
     * @returns {string} Texto seguro
     */
    escapeHtml: function (text) {
        if (text === undefined || text === null) return '';
        const str = String(text);
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return str.replace(/[&<>"']/g, function(m) { return map[m]; });
    },

    /**
     * Formatea un número como pesos colombianos o formato de moneda local ($ 0.00)
     * @param {number} amount Monto numérico
     * @returns {string} Texto formateado
     */
    formatCurrency: function (amount) {
        const num = parseFloat(amount) || 0;
        return '$' + num.toLocaleString('es-CO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    },

    /**
     * Formatea una fecha ISO a hora local legible (HH:MM AM/PM)
     * @param {string} isoString Fecha en formato ISO
     * @returns {string} Hora formateada
     */
    formatTime: function (isoString) {
        try {
            const date = new Date(isoString);
            return date.toLocaleTimeString('es-CO', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });
        } catch (e) {
            return '--:--';
        }
    },

    /**
     * Exporta datos en formato de tabla a un archivo CSV descargable
     * @param {Array<string>} headers Encabezados de la tabla
     * @param {Array<Array<string>>} rows Filas de datos
     * @param {string} filename Nombre del archivo a descargar
     */
    exportToCSV: function (headers, rows, filename = "reporte.csv") {
        try {
            // Añade BOM para asegurar que Excel reconozca caracteres latinos como tildes y eñes
            const BOM = "\uFEFF";
            let csvContent = BOM;
            
            // Une encabezados
            csvContent += headers.map(h => `"${h.replace(/"/g, '""')}"`).join(",") + "\r\n";
            
            // Une filas
            rows.forEach(row => {
                csvContent += row.map(cell => {
                    const cellStr = String(cell);
                    return `"${cellStr.replace(/"/g, '""')}"`;
                }).join(",") + "\r\n";
            });

            // Genera descarga mediante link virtual
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            
            if (navigator.msSaveBlob) { // Soporte IE
                navigator.msSaveBlob(blob, filename);
            } else {
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute("download", filename);
                link.style.visibility = 'hidden';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
            this.showToast(`Archivo "${filename}" descargado con éxito`);
        } catch (e) {
            console.error("Error exportando a CSV:", e);
            this.showToast("No se pudo exportar el archivo", true);
        }
    }
};

export default UI;

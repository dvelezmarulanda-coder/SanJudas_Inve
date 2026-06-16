/* Capa de Base de Datos y Persistencia Local (LocalStorage) */

const DB = {
    /**
     * Obtiene los datos correspondientes a una clave desde localStorage
     * @param {string} key Clave de almacenamiento
     * @returns {Array} Listado de objetos o arreglo vacío en caso de error o inexistencia
     */
    get: function (key) {
        try {
            const data = localStorage.getItem(key);
            if (!data) return [];
            const parsed = JSON.parse(data);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            console.error(`Error leyendo datos de la clave "${key}":`, e);
            return [];
        }
    },

    /**
     * Almacena datos correspondientes a una clave en localStorage
     * @param {string} key Clave de almacenamiento
     * @param {any} data Datos a almacenar
     * @returns {boolean} true si se guardó con éxito, false de lo contrario
     */
    set: function (key, data) {
        try {
            localStorage.setItem(key, JSON.stringify(data));
            return true;
        } catch (e) {
            console.error(`Error guardando datos para la clave "${key}":`, e);
            return false;
        }
    },

    /**
     * Busca un producto por su código de barras, soportando discrepancias de ceros a la izquierda (UPC-A vs EAN-13)
     * @param {string} codigo Código de barras buscado
     * @returns {object|null} El producto encontrado o null
     */
    findProductoByCodigo: function (codigo) {
        if (!codigo) return null;
        const productos = this.get('productos');
        
        // 1. Intento exacto
        let p = productos.find(prod => prod.codigo === codigo);
        if (p) return p;

        // 2. Si tiene un '0' al inicio, buscar sin el '0'
        if (codigo.startsWith('0')) {
            const sinCero = codigo.substring(1);
            p = productos.find(prod => prod.codigo === sinCero);
            if (p) return p;
        } else {
            // 3. Intentar buscando agregando un '0' al inicio (conversión UPC-A a EAN-13)
            const conCero = '0' + codigo;
            p = productos.find(prod => prod.codigo === conCero);
            if (p) return p;
        }

        return null;
    },

    /**
     * Busca el índice de un producto por su código de barras
     * @param {string} codigo Código de barras buscado
     * @returns {number} El índice en la lista de productos o -1
     */
    findProductoIndexByCodigo: function (codigo) {
        if (!codigo) return -1;
        const productos = this.get('productos');
        
        // 1. Intento exacto
        let idx = productos.findIndex(prod => prod.codigo === codigo);
        if (idx !== -1) return idx;

        // 2. Si tiene un '0' al inicio, buscar sin el '0'
        if (codigo.startsWith('0')) {
            const sinCero = codigo.substring(1);
            idx = productos.findIndex(prod => prod.codigo === sinCero);
            if (idx !== -1) return idx;
        } else {
            // 3. Intentar buscando con un '0' al inicio
            const conCero = '0' + codigo;
            idx = productos.findIndex(prod => prod.codigo === conCero);
            if (idx !== -1) return idx;
        }

        return -1;
    },

    /**
     * Inicializa los datos semilla en el sistema en caso de estar vacío
     */
    initSeedData: function () {
        // Reset del sistema por única vez para iniciar desde cero en producción
        if (!localStorage.getItem('system_reset_v1.8')) {
            localStorage.clear();
            localStorage.setItem('system_reset_v1.8', 'true');
        }

        // Inicializar arreglos vacíos si no existen
        if (!localStorage.getItem('proveedores')) {
            this.set('proveedores', []);
        }
        if (!localStorage.getItem('productos')) {
            this.set('productos', []);
        }
        if (!localStorage.getItem('ventas')) {
            this.set('ventas', []);
        }
        if (!localStorage.getItem('gastos')) {
            this.set('gastos', []);
        }
    }
};

export default DB;

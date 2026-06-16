/* Capa de Base de Datos Integrada con Supabase */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ubfpblbdxkwvghimzhrh.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZnBibGJkeGt3dmdoaW16aHJoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE2MjgxMDksImV4cCI6MjA5NzIwNDEwOX0.8n3whyxcG60V8ciEUElJxhsIRZpCi-sF0FyvH4NgQ-4';

const supabase = createClient(supabaseUrl, supabaseKey);

// Caché en memoria para mantener lecturas síncronas en la UI (rendimiento extremo)
const cache = {
    proveedores: [],
    productos: [],
    ventas: [],
    gastos: []
};

const DB = {
    supabase,

    /**
     * Obtiene los datos de la base de datos Supabase y llena el caché inicial
     */
    init: async function () {
        try {
            const [provRes, prodRes, venRes, gasRes] = await Promise.all([
                supabase.from('proveedores').select('*'),
                supabase.from('productos').select('*'),
                supabase.from('ventas').select('*'),
                supabase.from('gastos').select('*')
            ]);

            if (provRes.data) cache.proveedores = provRes.data;
            if (prodRes.data) cache.productos = prodRes.data;
            if (venRes.data) cache.ventas = venRes.data;
            if (gasRes.data) cache.gastos = gasRes.data;

            return true;
        } catch (error) {
            console.error('Error inicializando Supabase:', error);
            return false;
        }
    },

    /**
     * Obtiene los datos del caché local de manera síncrona
     */
    get: function (key) {
        return cache[key] || [];
    },

    /**
     * Función antigua para compatibilidad: No usar en nuevas operaciones,
     * reemplazada por insert, update y delete.
     */
    set: function(key, data) {
        cache[key] = data;
        // Solo para funciones antiguas como backup, re-escribe toda la tabla (peligroso)
    },

    /**
     * Inserta un nuevo registro en Supabase y actualiza el caché
     */
    insert: async function(table, data) {
        // Actualización optimista del caché
        if (cache[table]) cache[table].push(data);
        
        const { error } = await supabase.from(table).insert([data]);
        if (error) {
            console.error(`Error insertando en ${table}:`, error);
            return false;
        }
        return true;
    },

    /**
     * Actualiza un registro existente en Supabase y en el caché
     */
    update: async function(table, idColumn, idValue, data) {
        // Actualización optimista del caché
        if (cache[table]) {
            const idx = cache[table].findIndex(item => item[idColumn] === idValue);
            if (idx !== -1) {
                cache[table][idx] = { ...cache[table][idx], ...data };
            }
        }

        const { error } = await supabase.from(table).update(data).eq(idColumn, idValue);
        if (error) {
            console.error(`Error actualizando ${table}:`, error);
            return false;
        }
        return true;
    },

    /**
     * Elimina un registro de Supabase y del caché
     */
    delete: async function(table, idColumn, idValue) {
        // Actualización optimista
        if (cache[table]) {
            cache[table] = cache[table].filter(item => item[idColumn] !== idValue);
        }

        const { error } = await supabase.from(table).delete().eq(idColumn, idValue);
        if (error) {
            console.error(`Error eliminando en ${table}:`, error);
            return false;
        }
        return true;
    },

    /**
     * Actualiza varios productos al mismo tiempo (ej. después de una venta)
     */
    upsertProducts: async function(productosArray) {
        // Caché ya fue actualizado por la lógica local, solo enviamos a Supabase
        const { error } = await supabase.from('productos').upsert(productosArray);
        if (error) {
            console.error("Error upserting products:", error);
            return false;
        }
        return true;
    },

    /**
     * Funciones de Búsqueda Síncronas (mantienen lógica anterior)
     */
    findProductoByCodigo: function (codigo) {
        if (!codigo) return null;
        const productos = this.get('productos');
        
        let p = productos.find(prod => prod.codigo === codigo);
        if (p) return p;

        if (codigo.startsWith('0')) {
            const sinCero = codigo.substring(1);
            p = productos.find(prod => prod.codigo === sinCero);
            if (p) return p;
        } else {
            const conCero = '0' + codigo;
            p = productos.find(prod => prod.codigo === conCero);
            if (p) return p;
        }
        return null;
    },

    findProductoIndexByCodigo: function (codigo) {
        if (!codigo) return -1;
        const productos = this.get('productos');
        
        let idx = productos.findIndex(prod => prod.codigo === codigo);
        if (idx !== -1) return idx;

        if (codigo.startsWith('0')) {
            const sinCero = codigo.substring(1);
            idx = productos.findIndex(prod => prod.codigo === sinCero);
            if (idx !== -1) return idx;
        } else {
            const conCero = '0' + codigo;
            idx = productos.findIndex(prod => prod.codigo === conCero);
            if (idx !== -1) return idx;
        }
        return -1;
    }
};

export default DB;

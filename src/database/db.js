/* Capa de Base de Datos Integrada con Supabase, Mapeo Bidireccional y Realtime */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://xkwcjeydgwxfgtqqjlxo.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inhrd2NqZXlkZ3d4Zmd0cXFqbHhvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2MzU5MDcsImV4cCI6MjEwMDIxMTkwN30.YO9bkFKGDL2kZdQ_SJoNV1NbrUVZTxmo-fR9CjaukRs';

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
    _realtimeSub: null,

    /**
     * Mapea un objeto del modelo Frontend al esquema de columnas de Supabase
     */
    mapToDb: function (table, item) {
        if (!item || typeof item !== 'object') return item;
        const mapped = { ...item };
        if (table === 'productos') {
            if ('precioCosto' in mapped) { mapped.preciocosto = mapped.precioCosto; delete mapped.precioCosto; }
            if ('stockMinimo' in mapped) { mapped.stockminimo = mapped.stockMinimo; delete mapped.stockMinimo; }
            if ('fechaIngreso' in mapped) { mapped.fechaingreso = mapped.fechaIngreso; delete mapped.fechaIngreso; }
            if ('infoExtra' in mapped) { mapped.infoextra = mapped.infoExtra; delete mapped.infoExtra; }
        } else if (table === 'proveedores') {
            if ('correo' in mapped) { mapped.email = mapped.correo; delete mapped.correo; }
            const extra = {};
            if (mapped.banco) { extra.banco = mapped.banco; delete mapped.banco; }
            if (mapped.cuenta) { extra.cuenta = mapped.cuenta; delete mapped.cuenta; }
            if (mapped.opcional) { extra.opcional = mapped.opcional; delete mapped.opcional; }
            if (Object.keys(extra).length > 0) {
                mapped.notas = JSON.stringify({ ...(mapped.notas ? { text: mapped.notas } : {}), ...extra });
            }
        } else if (table === 'gastos') {
            if ('concepto' in mapped) { mapped.descripcion = mapped.concepto; delete mapped.concepto; }
        }
        return mapped;
    },

    /**
     * Mapea un objeto proveniente de Supabase al modelo JavaScript del Frontend
     */
    mapFromDb: function (table, item) {
        if (!item || typeof item !== 'object') return item;
        const mapped = { ...item };
        if (table === 'productos') {
            if ('preciocosto' in mapped) mapped.precioCosto = Number(mapped.preciocosto);
            if ('stockminimo' in mapped) mapped.stockMinimo = Number(mapped.stockminimo);
            if ('fechaingreso' in mapped) mapped.fechaIngreso = mapped.fechaingreso;
            if ('infoextra' in mapped) mapped.infoExtra = mapped.infoextra;
        } else if (table === 'proveedores') {
            if ('email' in mapped) mapped.correo = mapped.email;
            if (mapped.notas) {
                try {
                    const parsed = JSON.parse(mapped.notas);
                    if (typeof parsed === 'object' && parsed !== null) {
                        if (parsed.banco) mapped.banco = parsed.banco;
                        if (parsed.cuenta) mapped.cuenta = parsed.cuenta;
                        if (parsed.opcional) mapped.opcional = parsed.opcional;
                        if (parsed.text) mapped.notas = parsed.text;
                    }
                } catch (e) {
                    // Si no es JSON estándar, mantener como texto normal
                }
            }
        } else if (table === 'gastos') {
            if ('descripcion' in mapped) mapped.concepto = mapped.descripcion;
        }
        return mapped;
    },

    /**
     * Guarda el estado del caché local en localStorage para garantizar persistencia
     */
    saveToLocalStorage: function (table) {
        try {
            if (cache[table]) {
                localStorage.setItem(`sanjudas_${table}`, JSON.stringify(cache[table]));
            }
        } catch (e) {
            console.error(`Error guardando en localStorage (${table}):`, e);
        }
    },

    /**
     * Carga datos desde localStorage al caché
     */
    loadFromLocalStorage: function (table) {
        try {
            const data = localStorage.getItem(`sanjudas_${table}`);
            if (data) {
                const parsed = JSON.parse(data);
                if (Array.isArray(parsed)) {
                    cache[table] = parsed;
                    return true;
                }
            }
        } catch (e) {
            console.error(`Error leyendo de localStorage (${table}):`, e);
        }
        return false;
    },

    /**
     * Inicializa los datos cargando de localStorage y sincronizando bidireccionalmente con Supabase + Realtime
     */
    init: async function (onRealtimeChange) {
        // 1. Cargar primero desde localStorage (persistencia inmediata en UI)
        ['proveedores', 'productos', 'ventas', 'gastos'].forEach(table => {
            this.loadFromLocalStorage(table);
        });

        // 2. Sincronizar con Supabase
        try {
            const [provRes, prodRes, venRes, gasRes] = await Promise.allSettled([
                supabase.from('proveedores').select('*'),
                supabase.from('productos').select('*'),
                supabase.from('ventas').select('*'),
                supabase.from('gastos').select('*')
            ]);

            const processTableSync = async (res, table) => {
                if (res.status === 'fulfilled' && Array.isArray(res.value.data)) {
                    if (res.value.data.length > 0) {
                        // Supabase tiene datos: mapear al frontend y actualizar caché/localStorage
                        cache[table] = res.value.data.map(row => this.mapFromDb(table, row));
                        this.saveToLocalStorage(table);
                    } else if (cache[table].length > 0) {
                        // Supabase está vacío pero hay datos locales: subir datos locales a Supabase como respaldo
                        console.log(`[Supabase Backup] Respaldando ${cache[table].length} registros locales de ${table} hacia Supabase...`);
                        const dbArray = cache[table].map(item => this.mapToDb(table, item));
                        const { error } = await supabase.from(table).insert(dbArray);
                        if (error) {
                            console.warn(`[Supabase Backup Error] Error en respaldo de ${table}:`, error.message);
                        }
                    }
                }
            };

            await processTableSync(provRes, 'proveedores');
            await processTableSync(prodRes, 'productos');
            await processTableSync(venRes, 'ventas');
            await processTableSync(gasRes, 'gastos');

            // 3. Activar suscripción en tiempo real (Realtime)
            this.initRealtime(onRealtimeChange);

            return true;
        } catch (error) {
            console.warn('Supabase no disponible o inalcanzable. Operando en modo LocalStorage:', error);
            return true;
        }
    },

    /**
     * Suscripción Realtime a cambios en Supabase (INSERT, UPDATE, DELETE)
     */
    initRealtime: function (onRealtimeChange) {
        try {
            if (this._realtimeSub) return;

            this._realtimeSub = supabase
                .channel('sanjudas-realtime-changes')
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public' },
                    (payload) => {
                        const table = payload.table;
                        if (!cache[table]) return;

                        const eventType = payload.eventType; // INSERT, UPDATE, DELETE
                        if (eventType === 'INSERT' || eventType === 'UPDATE') {
                            const updatedItem = this.mapFromDb(table, payload.new);
                            const pk = table === 'productos' ? 'codigo' : 'id';
                            const idx = cache[table].findIndex(item => item[pk] === updatedItem[pk]);
                            if (idx !== -1) {
                                cache[table][idx] = { ...cache[table][idx], ...updatedItem };
                            } else {
                                cache[table].push(updatedItem);
                            }
                        } else if (eventType === 'DELETE') {
                            const pk = table === 'productos' ? 'codigo' : 'id';
                            const idVal = payload.old ? payload.old[pk] : undefined;
                            if (idVal !== undefined) {
                                cache[table] = cache[table].filter(item => item[pk] !== idVal);
                            }
                        }

                        this.saveToLocalStorage(table);
                        if (typeof onRealtimeChange === 'function') {
                            onRealtimeChange(table, eventType);
                        }
                    }
                )
                .subscribe((status) => {
                    console.log('[Supabase Realtime] Estado de conexión:', status);
                });
        } catch (e) {
            console.warn('Error iniciando canal Realtime de Supabase:', e);
        }
    },

    /**
     * Obtiene los datos del caché local de manera síncrona
     */
    get: function (key) {
        return cache[key] || [];
    },

    /**
     * Actualiza el caché completo de una clave y lo guarda en localStorage y Supabase
     */
    set: function(key, data) {
        cache[key] = Array.isArray(data) ? data : [];
        this.saveToLocalStorage(key);

        if (key === 'productos') {
            this.upsertProducts(cache[key]).catch(err => console.warn('Error en sync set productos:', err));
        }
        return true;
    },

    /**
     * Inserta un nuevo registro en caché, localStorage y Supabase
     */
    insert: async function(table, data) {
        if (!cache[table]) cache[table] = [];
        cache[table].push(data);
        this.saveToLocalStorage(table);

        try {
            const dbData = this.mapToDb(table, data);
            const { error } = await supabase.from(table).insert([dbData]);
            if (error) {
                console.warn(`[Supabase Sync Error] Insert en ${table}:`, error.message);
            }
        } catch (err) {
            console.warn(`[Supabase Sync Error] Red al insertar en ${table}:`, err);
        }
        return true;
    },

    /**
     * Actualiza un registro existente en caché, localStorage y Supabase
     */
    update: async function(table, idColumn, idValue, data) {
        if (cache[table]) {
            const idx = cache[table].findIndex(item => item[idColumn] === idValue);
            if (idx !== -1) {
                cache[table][idx] = { ...cache[table][idx], ...data };
            }
        }
        this.saveToLocalStorage(table);

        try {
            const dbData = this.mapToDb(table, data);
            const dbIdColumn = (table === 'productos' && idColumn === 'precioCosto') ? 'preciocosto' : idColumn;
            const { error } = await supabase.from(table).update(dbData).eq(dbIdColumn, idValue);
            if (error) {
                console.warn(`[Supabase Sync Error] Update en ${table}:`, error.message);
            }
        } catch (err) {
            console.warn(`[Supabase Sync Error] Red al actualizar ${table}:`, err);
        }
        return true;
    },

    /**
     * Elimina un registro de caché, localStorage y Supabase
     */
    delete: async function(table, idColumn, idValue) {
        if (cache[table]) {
            cache[table] = cache[table].filter(item => item[idColumn] !== idValue);
        }
        this.saveToLocalStorage(table);

        try {
            const { error } = await supabase.from(table).delete().eq(idColumn, idValue);
            if (error) {
                console.warn(`[Supabase Sync Error] Delete en ${table}:`, error.message);
            }
        } catch (err) {
            console.warn(`[Supabase Sync Error] Red al eliminar en ${table}:`, err);
        }
        return true;
    },

    /**
     * Actualiza varios productos al mismo tiempo (ej. después de una venta)
     */
    upsertProducts: async function(productosArray) {
        this.saveToLocalStorage('productos');
        try {
            const dbArray = productosArray.map(p => this.mapToDb('productos', p));
            const { error } = await supabase.from('productos').upsert(dbArray);
            if (error) {
                console.warn("[Supabase Sync Error] Upsert productos:", error.message);
            }
        } catch (err) {
            console.warn("[Supabase Sync Error] Red en upsert productos:", err);
        }
        return true;
    },

    /**
     * Funciones de Búsqueda Síncronas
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


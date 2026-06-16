/* Orquestador Principal de la Aplicación (main.js) */
import DB from './database/db.js';
import UI from './utils/ui.js';
import Icons from './utils/icons.js';
import DashboardModule from './modules/dashboard.js';
import ProductsModule from './modules/products.js';
import ProvidersModule from './modules/providers.js';
import InventoryModule from './modules/inventory.js';
import SalesModule from './modules/sales.js';

document.addEventListener('DOMContentLoaded', () => {
    // Inicializar clase de tab por defecto
    document.body.classList.add('tab-dashboard-active');

    // 1. Inicialización de datos semilla si es primera ejecución
    DB.initSeedData();

    // 2. Render de fecha de hoy con estilo elegante en español
    inicializarFechas();

    // 3. Inyección del Logo de la Tienda en el Sidebar
    const logoContainer = document.getElementById('logo-svg');
    if (logoContainer) {
        logoContainer.innerHTML = Icons.get('logo', 'sidebar-logo');
    }

    // 4. Inicializar escuchas globales de modales comunes
    UI.initModalListeners();

    // 5. Enrutamiento dinámico entre pestañas (Tabs)
    inicializarEnrutamientoTabs();

    // 6. Inyección de todos los iconos vectoriales al arrancar la UI
    Icons.replace();

    // 7. Lanzamiento de módulo Dashboard inicial
    DashboardModule.init();

    // 8. Mensaje de bienvenida profesional
    UI.showToast("Sistema de Gestión San Judas cargado correctamente");
});

/**
 * Muestra las fechas actuales en los elementos respectivos de la UI
 */
function inicializarFechas() {
    const opciones = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const fechaTexto = new Date().toLocaleDateString('es-ES', opciones);
    
    // Capitaliza la primera letra de la fecha
    const fechaFormateada = fechaTexto.charAt(0).toUpperCase() + fechaTexto.slice(1);

    const fechaHoyEl = document.getElementById('fecha-hoy');
    const fechaBarEl = document.getElementById('fecha-bar');

    if (fechaHoyEl) fechaHoyEl.textContent = fechaFormateada;
    if (fechaBarEl) fechaBarEl.textContent = fechaFormateada;
}

/**
 * Configura los eventos click en la barra lateral para intercambiar de sección
 */
function inicializarEnrutamientoTabs() {
    const sidebarButtons = document.querySelectorAll('.sidebar-nav .sidebar-btn');
    const sections = document.querySelectorAll('.main-content .section');
    const tituloSeccion = document.getElementById('titulo-seccion');

    const titulos = {
        'dashboard': 'Panel de Control',
        'productos': 'Catálogo de Productos',
        'proveedores': 'Directorio de Proveedores',
        'inventario': 'Control de Inventario',
        'ventas': 'Caja Registradora / POS'
    };

    sidebarButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');

            // 1. Intercambiar clases activas en botones y en el body
            sidebarButtons.forEach(b => {
                b.classList.remove('active');
                document.body.classList.remove(`tab-${b.getAttribute('data-tab')}-active`);
            });
            btn.classList.add('active');
            document.body.classList.add(`tab-${targetTab}-active`);

            // 2. Intercambiar visibilidad de secciones HTML
            sections.forEach(sec => sec.classList.remove('active'));
            const targetSection = document.getElementById(`sec-${targetTab}`);
            if (targetSection) targetSection.classList.add('active');

            // 3. Modificar título en la barra superior
            if (tituloSeccion) {
                tituloSeccion.textContent = titulos[targetTab] || 'Tienda Naturista';
            }

            // 4. Inicializar y refrescar el módulo seleccionado al entrar a la sección
            switch (targetTab) {
                case 'dashboard':
                    DashboardModule.init();
                    break;
                case 'productos':
                    ProductsModule.init();
                    break;
                case 'proveedores':
                    ProvidersModule.init();
                    break;
                case 'inventario':
                    InventoryModule.init();
                    break;
                case 'ventas':
                    SalesModule.init();
                    // Coloca de forma inteligente el foco en el lector de códigos de barras al entrar al POS
                    setTimeout(() => {
                        const scanInput = document.getElementById('scan-input');
                        if (scanInput) scanInput.focus();
                    }, 200);
                    break;
            }

            // 5. Inyectar iconos dinámicos dentro de la nueva sección recién pintada
            Icons.replace(targetSection);
        });
    });
}

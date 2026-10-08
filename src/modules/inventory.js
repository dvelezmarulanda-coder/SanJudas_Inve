/* Módulo de Inventario (Unificado con ProductsModule) */
import ProductsModule from './products.js';

const InventoryModule = {
    init: function () {
        ProductsModule.init();
    },
    render: function () {
        ProductsModule.render();
    },
    bindEvents: function () {
        ProductsModule.bindEvents();
    },
    renderLoteBadge: function (lote) {
        return ProductsModule.renderLoteBadge(lote);
    },
    ajusteRapido: function (codigo, delta) {
        return ProductsModule.ajusteRapido(codigo, delta);
    },
    abrirModalAjuste: function (codigo) {
        return ProductsModule.abrirModalAjuste(codigo);
    },
    confirmarAjuste: function () {
        return ProductsModule.confirmarAjuste();
    }
};

export default InventoryModule;

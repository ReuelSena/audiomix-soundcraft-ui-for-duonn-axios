// @axm/shared — contrato entre ponte (bridge) e app.
// Modelo NEUTRO de mesa (independente de marca) + protocolo JSON ponte⇄app.
// Drivers (Axios, Mock, futuramente UI24) traduzem do modelo neutro para a mesa real.
export * from './model.ts';
export * from './messages.ts';

// Конфигурация Smart Route. Для публичного проекта задайте свои/разрешённые сервисы.
// По умолчанию публичные демо-серверы доступны только при локальном запуске Lab.
window.ACCIDENT_ROUTE_CONFIG = {
  nominatimBase: '',
  // Только собственный или разрешённый Photon для автодополнения.
  autocompleteBase: '',
  addressIndex: './route-addresses.json',
  valhallaBase: '',
  tileUrl: '',
  tileAttribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  clientId: 'alexh10-web/accident-ai-lab'
};

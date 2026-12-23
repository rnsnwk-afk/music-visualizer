// Готовые наборы цветов: фон и пять красок к нему.
export const PALETTES = [
  { name: 'Мандарин', ground: '#1d0d12', colors: ['#ff4d2e', '#ff9f1c', '#ffe45e', '#ff6b9d', '#7ae7c7'] },
  { name: 'Павлин', ground: '#04181f', colors: ['#00d1b2', '#1893ff', '#8cf5a0', '#ffd23f', '#2f5bff'] },
  { name: 'Изразцы', ground: '#0d2a63', colors: ['#fff4d6', '#35c9f5', '#ffc247', '#2f86f0', '#1fc4a8'] },
  { name: 'Хохлома', ground: '#140b08', colors: ['#f0260f', '#ffb400', '#ffe08a', '#3aa845', '#ff6a3a'] },
  { name: 'Гжель', ground: '#f3f7ff', colors: ['#0b3ea8', '#3f7ff0', '#86b6ff', '#0a2463', '#5a9bff'] },
  { name: 'Фламинго', ground: '#2b0a25', colors: ['#ff2e7e', '#ff94bb', '#ffdbe6', '#ff8142', '#c07bff'] },
  { name: 'Сияние', ground: '#040a1c', colors: ['#35f2b0', '#4dd8ff', '#b0ff74', '#7f91ff', '#f8ff96'] },
  { name: 'Ярмарка', ground: '#fbeed7', colors: ['#d7263d', '#12908a', '#f46036', '#2e2a5e', '#eaa117'] },
  { name: 'Мята', ground: '#09302a', colors: ['#b8ffde', '#3ddc97', '#ffe66d', '#ff8c61', '#f4fff8'] },
  { name: 'Лимонад', ground: '#fff5c9', colors: ['#ff5757', '#00b8b5', '#ffab00', '#4c56a8', '#ff8552'] },
  { name: 'Рубин', ground: '#1b0008', colors: ['#ff1f4b', '#ff7a93', '#ffb8a8', '#ffdca6', '#cf0a37'] },
  { name: 'Серебро', ground: '#0d0e10', colors: ['#ffffff', '#c9ced6', '#8f96a3', '#f2ece0', '#666d79'] },
];
const part = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
/** Цвет для видеокарты: числа от 0 до 1. */
export const vec = (hex) => part(hex);
export const flat = (colors) => new Float32Array(colors.flatMap(part));
export const isDark = (hex) => { const [r, g, b] = part(hex); return 0.3 * r + 0.59 * g + 0.11 * b < 0.5; };

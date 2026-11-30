// index.html の <script> から「UI状態」より前の純粋関数部分を取り出して読み込む
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const js = html.split('<script>')[1].split('/* ===== UI状態')[0];
const names = ['parseNL', 'parseNLMulti', 'normalize', 'parseTimes', 'parseWeekdays', 'parseRowValue', 'segFromParsed', 'genCandidates', 'HOLIDAYS'];
module.exports = new Function(js + ';return {' + names.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(',') + '};')();

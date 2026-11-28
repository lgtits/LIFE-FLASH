#!/usr/bin/env node
/**
 * CSV → JSON 轉換器
 *
 * 用法：
 *   node scripts/csv-to-json.js                 # 自動抓根目錄所有 .csv，輸出到 public/data.json
 *   node scripts/csv-to-json.js a.csv out.json  # 指定輸入 / 輸出
 *
 * 解析邏輯在 src/utils/csv.js（網頁讀 Google 試算表時也共用）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { csvToJson } from '../src/utils/csv.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function main() {
  const [, , inArg, outArg] = process.argv
  const inputs = inArg
    ? [path.resolve(inArg)]
    : fs
        .readdirSync(ROOT)
        .filter((f) => f.toLowerCase().endsWith('.csv'))
        .map((f) => path.join(ROOT, f))

  if (!inputs.length) {
    console.error('找不到任何 .csv 檔')
    process.exit(1)
  }

  let columns = []
  const records = []
  for (const file of inputs) {
    const result = csvToJson(fs.readFileSync(file, 'utf8'))
    if (!columns.length) columns = result.columns
    for (const r of result.records) {
      records.push({ ...r, id: records.length + 1, source: path.basename(file) })
    }
  }

  const out = outArg ? path.resolve(outArg) : path.join(ROOT, 'public', 'data.json')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(
    out,
    JSON.stringify({ generatedAt: new Date().toISOString(), columns, records }, null, 2),
    'utf8',
  )
  console.log(`✔ ${inputs.length} 個 CSV → ${records.length} 筆資料 → ${path.relative(ROOT, out)}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}

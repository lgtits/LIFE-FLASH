#!/usr/bin/env node
/**
 * CSV → JSON 轉換器
 *
 * 用法：
 *   node scripts/csv-to-json.js                 # 自動抓根目錄所有 .csv，輸出到 public/data.json
 *   node scripts/csv-to-json.js a.csv out.json  # 指定輸入 / 輸出
 *
 * 支援：UTF-8 BOM、雙引號欄位、欄位內逗號 / 換行、"" 跳脫。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** RFC 4180 CSV 解析，回傳二維陣列 */
export function parseCSV(text) {
  text = text.replace(/^﻿/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  // 去掉完全空白的列
  return rows.filter((r) => r.some((v) => v.trim() !== ''))
}

/** 依表頭關鍵字對應成好用的欄位名稱；對不上的保留原表頭 */
const FIELD_RULES = [
  { key: 'timestamp', test: (h) => h.includes('時間') },
  { key: 'thankTo', test: (h) => h.includes('感謝哪位') },
  { key: 'message', test: (h) => h.includes('感謝的話') },
  { key: 'grace', test: (h) => h.includes('恩典') || h.includes('高光') },
]

function headerToKey(header) {
  const h = header.trim()
  const rule = FIELD_RULES.find((r) => r.test(h))
  return rule ? rule.key : h
}

export function csvToJson(text) {
  const [header, ...body] = parseCSV(text)
  const keys = header.map(headerToKey)
  const columns = header.map((h, i) => ({ key: keys[i], label: h.trim() }))

  const records = body.map((cells, idx) => {
    const obj = { id: idx + 1 }
    keys.forEach((k, i) => {
      obj[k] = (cells[i] ?? '').trim()
    })
    return obj
  })

  return { columns, records }
}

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

import { useMemo, useState } from 'react'

const REQUIRED_FIELDS = ['date', 'brand', 'sku', 'pv', 'uu']

function parseCSV(text) {
  const lines = text.split(/\r?\n/).filter(Boolean)
  if (lines.length < 2) return []

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase())
  const missing = REQUIRED_FIELDS.filter(field => !headers.includes(field))
  if (missing.length > 0) {
    throw new Error(`缺少字段：${missing.join('、')}（必须包含：date, brand, sku, pv, uu）`)
  }

  const idx = Object.fromEntries(headers.map((h, i) => [h, i]))

  return lines.slice(1).map((line, lineNo) => {
    const cols = line.split(',').map(c => c.trim())
    const pv = Number(cols[idx.pv] || 0)
    const uu = Number(cols[idx.uu] || 0)
    return {
      rowNo: lineNo + 2,
      date: cols[idx.date],
      brand: cols[idx.brand],
      sku: cols[idx.sku],
      pv: Number.isFinite(pv) ? pv : 0,
      uu: Number.isFinite(uu) ? uu : 0
    }
  })
}

function formatNumber(n) {
  return new Intl.NumberFormat('zh-CN').format(n)
}

export default function FADailyReportPage() {
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')

  const summary = useMemo(() => {
    if (!rows.length) return null

    const totalPV = rows.reduce((acc, item) => acc + item.pv, 0)
    const totalUU = rows.reduce((acc, item) => acc + item.uu, 0)
    const avgPVPerUU = totalUU > 0 ? (totalPV / totalUU).toFixed(2) : '0.00'

    const brandMap = rows.reduce((acc, item) => {
      if (!acc[item.brand]) {
        acc[item.brand] = { brand: item.brand, pv: 0, uu: 0, skuCount: new Set() }
      }
      acc[item.brand].pv += item.pv
      acc[item.brand].uu += item.uu
      acc[item.brand].skuCount.add(item.sku)
      return acc
    }, {})

    const brandStats = Object.values(brandMap)
      .map(item => ({
        brand: item.brand,
        pv: item.pv,
        uu: item.uu,
        skuCount: item.skuCount.size,
        pvPerUU: item.uu > 0 ? item.pv / item.uu : 0
      }))
      .sort((a, b) => b.pv - a.pv)

    const topBrand = brandStats[0]
    const lowestEfficiencyBrand = [...brandStats].sort((a, b) => a.pvPerUU - b.pvPerUU)[0]

    return {
      totalPV,
      totalUU,
      avgPVPerUU,
      brandStats,
      topBrand,
      lowestEfficiencyBrand
    }
  }, [rows])

  const onUpload = async e => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseCSV(text)
      setRows(parsed)
      setError('')
      setFileName(file.name)
    } catch (err) {
      setRows([])
      setFileName('')
      setError(err.message || '解析失败，请检查文件格式')
    }
  }

  const insights = useMemo(() => {
    if (!summary) return []

    const list = []
    if (summary.topBrand) {
      list.push(`【品牌贡献】PV最高品牌是 ${summary.topBrand.brand}，贡献 PV ${formatNumber(summary.topBrand.pv)}，建议优先复用其详情页素材策略。`)
    }

    if (summary.lowestEfficiencyBrand) {
      list.push(`【流量效率】${summary.lowestEfficiencyBrand.brand} 的 PV/UU 为 ${summary.lowestEfficiencyBrand.pvPerUU.toFixed(2)}，为当前最低，建议排查详情页加载速度与卖点信息完整性。`)
    }

    if (summary.brandStats.length >= 2) {
      const top2 = summary.brandStats.slice(0, 2).reduce((acc, item) => acc + item.pv, 0)
      const ratio = ((top2 / summary.totalPV) * 100).toFixed(1)
      list.push(`【集中度】TOP2品牌合计占总PV ${ratio}% ，若占比持续提升需警惕流量过度集中风险。`)
    }

    return list
  }, [summary])

  return (
    <main className='max-w-6xl mx-auto p-6 md:p-10'>
      <h1 className='text-3xl font-bold mb-3'>FA自动化零部件（非自营）经营日报看板</h1>
      <p className='text-gray-600 mb-6'>
        用于代理品牌商家入驻模式下，按日汇总各品牌商品详情页 PV / UU，并自动输出关键经营洞察。
      </p>

      <section className='bg-gray-50 border rounded-xl p-5 mb-6'>
        <p className='font-medium mb-2'>1）上传最新日报CSV</p>
        <p className='text-sm text-gray-600 mb-3'>字段要求：date, brand, sku, pv, uu（首行为表头）</p>
        <input type='file' accept='.csv' onChange={onUpload} className='block' />
        {fileName && <p className='text-sm text-green-700 mt-2'>已加载：{fileName}</p>}
        {error && <p className='text-sm text-red-600 mt-2'>错误：{error}</p>}
      </section>

      {summary && (
        <>
          <section className='grid grid-cols-1 md:grid-cols-3 gap-4 mb-6'>
            <div className='border rounded-xl p-4'><p className='text-sm text-gray-500'>总PV</p><p className='text-2xl font-semibold'>{formatNumber(summary.totalPV)}</p></div>
            <div className='border rounded-xl p-4'><p className='text-sm text-gray-500'>总UU</p><p className='text-2xl font-semibold'>{formatNumber(summary.totalUU)}</p></div>
            <div className='border rounded-xl p-4'><p className='text-sm text-gray-500'>整体PV/UU</p><p className='text-2xl font-semibold'>{summary.avgPVPerUU}</p></div>
          </section>

          <section className='mb-6'>
            <h2 className='text-xl font-semibold mb-3'>2）品牌明细（按PV降序）</h2>
            <div className='overflow-x-auto border rounded-xl'>
              <table className='min-w-full text-sm'>
                <thead className='bg-gray-100'>
                  <tr>
                    <th className='p-3 text-left'>品牌</th>
                    <th className='p-3 text-right'>PV</th>
                    <th className='p-3 text-right'>UU</th>
                    <th className='p-3 text-right'>SKU数</th>
                    <th className='p-3 text-right'>PV/UU</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.brandStats.map(item => (
                    <tr key={item.brand} className='border-t'>
                      <td className='p-3'>{item.brand}</td>
                      <td className='p-3 text-right'>{formatNumber(item.pv)}</td>
                      <td className='p-3 text-right'>{formatNumber(item.uu)}</td>
                      <td className='p-3 text-right'>{formatNumber(item.skuCount)}</td>
                      <td className='p-3 text-right'>{item.pvPerUU.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className='text-xl font-semibold mb-3'>3）关键性洞察（可直接汇报经营层）</h2>
            <ul className='list-disc pl-6 space-y-2'>
              {insights.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  )
}

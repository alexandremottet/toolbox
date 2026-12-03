---
'@toolbox/cnc-stock': minor
'@toolbox/cnc-prep': minor
---

Prépa CNC: reuse a jig already printed ("Patron existant"), taken from another project or entered by hand (corner hole → stock corner offset, arm lengths). In grid mode the stock is only placed where its reference corner fits that jig; the jig panel warns when the stock is off it, shorter than an arm or on another pitch. cnc-stock: `StockOptions.anchor` for `minimumStock`, `fillStock` and the variants, `gaugeFit`, and `GaugeOptions.fit` in `gridGauge`.

// コート図を2Dと3Dのどちらで見るか。このタブを閉じるまで覚える。
// 保存場所が使えないブラウザでは、毎回2Dから始める。
export type CourtView = '2d' | '3d'

const KEY = 'basketball-iq:court-view'

export function loadCourtView(): CourtView {
  try {
    return sessionStorage.getItem(KEY) === '3d' ? '3d' : '2d'
  } catch {
    return '2d'
  }
}

export function saveCourtView(v: CourtView) {
  try {
    sessionStorage.setItem(KEY, v)
  } catch {
    // 保存できなくても、この画面では切り替わる
  }
}

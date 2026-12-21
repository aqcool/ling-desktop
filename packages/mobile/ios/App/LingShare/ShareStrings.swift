import Foundation

/// What the share extension says, in the phone's language. The extension shows at most a
/// notification or a one-button alert, so its few lines live here instead of a strings
/// table per language in the Xcode project.
struct ShareStrings {
    /// Notification body when the share opened a draft.
    let openDraft: String
    /// Notification body when every item was refused; the app names them.
    let nothingTaken: String
    /// Alert shown when notifications are off.
    let savedTitle: String
    let savedMessage: String
    /// Alert shown when notifications are off and nothing could be attached; the app
    /// names each refused item once it is opened.
    let failedTitle: String
    let failedMessage: String
    let ok: String

    static func forPreferredLanguages(_ preferences: [String] = Locale.preferredLanguages) -> ShareStrings {
        let language = Bundle.preferredLocalizations(from: Array(table.keys), forPreferences: preferences).first
        return language.flatMap { table[$0] } ?? table["en"]!
    }

    static let table: [String: ShareStrings] = [
        "en": .init(
            openDraft: "Tap to open the draft in ling",
            nothingTaken: "ling couldn't attach this. Tap to see why",
            savedTitle: "Saved to ling",
            savedMessage: "Open ling to continue in a new draft.",
            failedTitle: "Couldn't attach to ling",
            failedMessage: "Open ling to see why.",
            ok: "OK"),
        "ar": .init(
            openDraft: "اضغط لفتح المسودة في ling",
            nothingTaken: "تعذّر على ling إرفاق هذا. اضغط لمعرفة السبب",
            savedTitle: "تم الحفظ في ling",
            savedMessage: "افتح ling للمتابعة في مسودة جديدة.",
            failedTitle: "تعذّر الإرفاق في ling",
            failedMessage: "افتح ling لمعرفة السبب.",
            ok: "حسنًا"),
        "de": .init(
            openDraft: "Tippen, um den Entwurf in ling zu öffnen",
            nothingTaken: "ling konnte das nicht anhängen. Tippen für Details",
            savedTitle: "In ling gespeichert",
            savedMessage: "Öffne ling, um in einem neuen Entwurf weiterzumachen.",
            failedTitle: "Anhängen in ling fehlgeschlagen",
            failedMessage: "Öffne ling, um den Grund zu sehen.",
            ok: "OK"),
        "es": .init(
            openDraft: "Toca para abrir el borrador en ling",
            nothingTaken: "ling no pudo adjuntar esto. Toca para ver el motivo",
            savedTitle: "Guardado en ling",
            savedMessage: "Abre ling para continuar en un borrador nuevo.",
            failedTitle: "No se pudo adjuntar en ling",
            failedMessage: "Abre ling para ver el motivo.",
            ok: "OK"),
        "fr": .init(
            openDraft: "Touchez pour ouvrir le brouillon dans ling",
            nothingTaken: "ling n'a pas pu joindre ceci. Touchez pour voir pourquoi",
            savedTitle: "Enregistré dans ling",
            savedMessage: "Ouvrez ling pour continuer dans un nouveau brouillon.",
            failedTitle: "Impossible de joindre dans ling",
            failedMessage: "Ouvrez ling pour voir pourquoi.",
            ok: "OK"),
        "he": .init(
            openDraft: "הקש כדי לפתוח את הטיוטה ב-ling",
            nothingTaken: "ling לא הצליח לצרף את זה. הקש כדי לראות למה",
            savedTitle: "נשמר ב-ling",
            savedMessage: "פתח את ling כדי להמשיך בטיוטה חדשה.",
            failedTitle: "לא ניתן לצרף ב-ling",
            failedMessage: "פתח את ling כדי לראות למה.",
            ok: "אישור"),
        "ja": .init(
            openDraft: "タップしてLingで下書きを開く",
            nothingTaken: "lingに添付できませんでした。タップして理由を確認",
            savedTitle: "lingに保存しました",
            savedMessage: "lingを開くと新しい下書きで続けられます。",
            failedTitle: "lingに添付できませんでした",
            failedMessage: "lingを開いて理由を確認してください。",
            ok: "OK"),
        "ko": .init(
            openDraft: "탭하여 ling에서 초안 열기",
            nothingTaken: "ling에 첨부하지 못했습니다. 탭하여 이유 보기",
            savedTitle: "ling에 저장됨",
            savedMessage: "ling를 열어 새 초안에서 계속하세요.",
            failedTitle: "ling에 첨부하지 못했습니다",
            failedMessage: "ling를 열어 이유를 확인하세요.",
            ok: "확인"),
        "nl": .init(
            openDraft: "Tik om het concept in ling te openen",
            nothingTaken: "ling kon dit niet bijvoegen. Tik om te zien waarom",
            savedTitle: "Bewaard in ling",
            savedMessage: "Open ling om verder te gaan in een nieuw concept.",
            failedTitle: "Bijvoegen in ling mislukt",
            failedMessage: "Open ling om te zien waarom.",
            ok: "OK"),
        "pl": .init(
            openDraft: "Stuknij, aby otworzyć szkic w ling",
            nothingTaken: "ling nie mógł tego dołączyć. Stuknij, aby zobaczyć dlaczego",
            savedTitle: "Zapisano w ling",
            savedMessage: "Otwórz ling, aby kontynuować w nowym szkicu.",
            failedTitle: "Nie udało się dołączyć w ling",
            failedMessage: "Otwórz ling, aby zobaczyć dlaczego.",
            ok: "OK"),
        "pt-BR": .init(
            openDraft: "Toque para abrir o rascunho no ling",
            nothingTaken: "O ling não conseguiu anexar isto. Toque para ver o motivo",
            savedTitle: "Salvo no ling",
            savedMessage: "Abra o ling para continuar em um novo rascunho.",
            failedTitle: "Não foi possível anexar no ling",
            failedMessage: "Abra o ling para ver o motivo.",
            ok: "OK"),
        "tr": .init(
            openDraft: "Taslağı ling'da açmak için dokunun",
            nothingTaken: "ling bunu ekleyemedi. Nedenini görmek için dokunun",
            savedTitle: "ling'a kaydedildi",
            savedMessage: "Yeni bir taslakta devam etmek için ling'ı açın.",
            failedTitle: "ling'a eklenemedi",
            failedMessage: "Nedenini görmek için ling'ı açın.",
            ok: "Tamam"),
        "uk": .init(
            openDraft: "Торкніться, щоб відкрити чернетку в ling",
            nothingTaken: "ling не вдалося це прикріпити. Торкніться, щоб побачити чому",
            savedTitle: "Збережено в ling",
            savedMessage: "Відкрийте ling, щоб продовжити в новій чернетці.",
            failedTitle: "Не вдалося прикріпити в ling",
            failedMessage: "Відкрийте ling, щоб побачити чому.",
            ok: "OK"),
        "zh-Hans": .init(
            openDraft: "轻点以在 ling 中打开草稿",
            nothingTaken: "ling 无法附加此内容。轻点查看原因",
            savedTitle: "已保存到 ling",
            savedMessage: "打开 ling 以在新草稿中继续。",
            failedTitle: "无法附加到 ling",
            failedMessage: "打开 ling 查看原因。",
            ok: "好"),
        "zh-Hant": .init(
            openDraft: "點一下以在 ling 中開啟草稿",
            nothingTaken: "ling 無法附加此內容。點一下查看原因",
            savedTitle: "已儲存到 ling",
            savedMessage: "開啟 ling 以在新草稿中繼續。",
            failedTitle: "無法附加到 ling",
            failedMessage: "開啟 ling 查看原因。",
            ok: "好"),
    ]
}

import { protectTranslationText } from "./translation-protected-text.mjs";

// Locally reviewed replacements for a rejected field only. Keep the Japanese
// search terms verbatim in the runnable example, and transliterate them in prose.
// Key by both path and exact original so an edit can never inherit stale copy.
const station = new Map([
  [
    "/frontmatter/title",
    {
      source:
        "「船橋駅」で遠方のバス停が混じる。経路検索の駅名をどこまで正規化するか",
      fr: "Jusqu’où normaliser les noms de gare pour éviter de proposer des arrêts de bus éloignés quand on cherche Funabashi ?",
      ko: "후나바시역을 검색했는데 먼 곳의 버스 정류장이 나온다. 역명은 어디까지 정규화해야 할까?",
      ru: "Почему поиск станции Фунабаси находит далёкие автобусные остановки и как нормализовать названия станций",
    },
  ],
  [
    "/body/0",
    {
      source:
        "「JR 船橋駅」を検索すると、別の地域の「船橋」というバス停まで候補になりました。「駅」を削ってから検索すると、利用者が鉄道を指定したという手掛かりまで失ってしまいます。",
      fr: "En cherchant « JR Funabashi-eki », on obtenait aussi un arrêt de bus nommé « Funabashi » dans une autre région. Supprimer le suffixe « eki » (gare) avant la recherche fait perdre un indice essentiel. La personne cherche à prendre le train.",
      ko: "‘JR 후나바시역’을 검색했더니 다른 지역의 ‘후나바시’ 버스 정류장까지 후보에 올랐습니다. 검색 전에 ‘역’을 떼어 내면 사용자가 철도를 지정했다는 단서도 사라집니다.",
      ru: "По запросу «JR Фунабаси-эки» среди результатов оказалась и автобусная остановка «Фунабаси» в другом регионе. Если убрать суффикс «эки» («станция») до поиска, мы потеряем подсказку о том, что пользователь ищет железнодорожную станцию.",
    },
  ],
  [
    "/body/9",
    {
      source:
        "「船橋」は3候補、「船橋駅」は1候補、「中央駅」は鉄道だけでも2候補です。一つに絞れないときは地域と路線を併記します。元の検索語も残し、選び直しで再入力を求めない設計にします。",
      fr: "« Funabashi » donne 3 résultats, « Funabashi-eki » en donne 1 et « Chūō-eki » correspond à 2 gares même si l’on limite la recherche au train. Si plusieurs possibilités subsistent, indiquez la région et la ligne. Conservez la requête initiale pour que la personne puisse modifier son choix sans la ressaisir.",
      ko: "‘후나바시’의 검색 결과는 3개, ‘후나바시역’은 1개, ‘주오역’은 철도역만 해도 2개입니다. 하나로 좁히기 어려울 때는 지역과 노선을 함께 표시합니다. 사용자가 다시 선택할 때 입력을 반복하지 않도록 원래 검색어도 유지합니다.",
      ru: "Для «Фунабаси» нашлось 3 варианта, для «Фунабаси-эки» — 1, а для «Тюо-эки» — 2, даже если учитывать только железную дорогу. Если остаётся несколько вариантов, покажите регион и линию. Сохраните исходный запрос, чтобы при повторном выборе его не пришлось вводить заново.",
    },
  ],
  [
    "/body/12",
    {
      source:
        "運用例では遠方の同名バス停2件が駅の特定を妨げていました。本物のデータには名称自体が「駅」で終わる停留所もあるため、正式名称での完全一致を先に調べ、種別を画面で指定できるようにします。",
      fr: "En pratique, 2 arrêts de bus éloignés portant le même nom compliquaient l’identification de la gare. Dans les données réelles, le nom de certains arrêts se termine lui aussi par « eki ». Cherchez d’abord une correspondance exacte avec le nom officiel et permettez de choisir le type de transport à l’écran.",
      ko: "실제 운영에서는 멀리 떨어진 동명의 버스 정류장 2곳 때문에 역을 특정하기 어려웠습니다. 실제 데이터에는 정류장 이름 자체가 ‘역’으로 끝나는 경우도 있으므로 공식 명칭과 정확히 일치하는지 먼저 확인하고 화면에서 교통수단을 지정할 수 있게 합니다.",
      ru: "На практике определить нужную станцию мешали 2 одноимённые автобусные остановки вдалеке от неё. В реальных данных названия некоторых остановок тоже заканчиваются на «эки». Сначала проверьте точное совпадение с официальным названием и дайте пользователю выбрать вид транспорта на экране.",
    },
  ],
]);

export function reviewedInsightText(sourcePath, locale, entry) {
  if (sourcePath !== "src/content/insights/station-stop-resolution.md") return;
  const review = station.get(entry.id);
  if (
    !review ||
    review.source !== entry.source ||
    !["fr", "ko", "ru"].includes(locale)
  )
    return;
  const text = review[locale];
  // Reuse the original marker for each number, in order. Never infer a value
  // or let a reviewed string change a protected code span, URL or placeholder.
  const tokens = [...protectTranslationText(entry.source).tokens];
  const values = text.match(/\d+(?:[.,]\d+)*/gu) ?? [];
  if (
    values.length !== tokens.length ||
    tokens.some(([, value], i) => value !== values[i])
  )
    return;
  let index = 0;
  return text.replace(/\d+(?:[.,]\d+)*/gu, () => tokens[index++][0]);
}

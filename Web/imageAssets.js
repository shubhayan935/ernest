const assetReference = /^(?:\.\.\/)*\.assets\/([0-9a-f]{64}\.[a-z0-9]+)$/
const inlineImage = /data:image\/[a-z0-9.+-]+(?:;[^;,\s<>")]+)*;base64,[a-z0-9+/=%]+/gi
const code = /^[ \t]*(?:>[ \t]*)*(?<fence>\x60{3,}(?!\x60)|~{3,}(?!~))[^\r\n]*(?:\r?\n|$)[\s\S]*?(?:^[ \t]*(?:>[ \t]*)*\k<fence>(?:(?<=\x60)\x60*|(?<=~)~*)[ \t]*\r?$|(?![\s\S]))|(?<![\\\x60])(?<ticks>\x60+)(?!\x60)(?:(?!\r?\n[ \t]*\r?\n)[\s\S])*?(?<!\x60)\k<ticks>(?!\x60)/gm

function inlineImageMatches(text) {
  if (!/data:image\//i.test(text)) return []
  const protectedRanges = [...text.matchAll(code)].map(({ index, 0: value }) => [index, index + value.length])
  return [...text.matchAll(inlineImage)].filter(({ index }) => !protectedRanges.some(([start, end]) => index >= start && index < end))
}

export function imageDisplayURL(source) {
  const name = assetReference.exec(source)?.[1]
  return name ? 'ernest-asset://image/' + name : source
}

export async function externalizeInlineImages(text, store, replacements = new Map()) {
  for (const [source] of inlineImageMatches(text)) {
    if (!replacements.has(source)) {
      const reference = await store(source)
      if (reference) replacements.set(source, reference)
    }
  }
  return replacements
}

export function replaceInlineImages(text, replacements) {
  for (const { 0: source, index } of inlineImageMatches(text).reverse()) {
    if (replacements.has(source)) text = text.slice(0, index) + replacements.get(source) + text.slice(index + source.length)
  }
  return text
}

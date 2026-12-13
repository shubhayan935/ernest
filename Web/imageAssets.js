const assetReference = /^(?:\.\.\/)*\.assets\/([0-9a-f]{64}\.[a-z0-9]+)$/
const inlineImage = /data:image\/[a-z0-9.+-]+(?:;[^;,\s<>")]+)*;base64,[a-z0-9+/=%]+/gi

export function imageDisplayURL(source) {
  const name = assetReference.exec(source)?.[1]
  return name ? 'ernest-asset://image/' + name : source
}

export async function externalizeInlineImages(text, store) {
  const replacements = new Map()
  for (const [source] of text.matchAll(inlineImage)) {
    if (!replacements.has(source)) replacements.set(source, await store(source))
  }
  return replacements
}

export function replaceInlineImages(text, replacements) {
  return text.replace(inlineImage, source => replacements.get(source) ?? source)
}

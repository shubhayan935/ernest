const docLink = /^https?:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/[\w-]{20,}/i

export const isGoogleDocLink = text => docLink.test(text?.trim() ?? '')

export const pageLink = page => 'ernest://page/' + page.split('/').map(encodeURIComponent).join('/')

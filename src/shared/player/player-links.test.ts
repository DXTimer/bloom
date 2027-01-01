import { describe, expect, it } from 'vitest'
import { isPlayableLink, isPlayerPage, isSignInRefused, playerLink } from './player-links'

describe('playerLink', () => {
  it.each([
    [
      'https://youtu.be/aqz-KE-bpKQ?si=abc&t=30',
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=30'
    ],
    [
      ' youtube.com/watch?v=aqz-KE-bpKQ&list=PL123&index=2&pp=x ',
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PL123&index=2'
    ],
    ['http://m.youtube.com/shorts/aqz-KE-bpKQ?si=1', 'https://www.youtube.com/shorts/aqz-KE-bpKQ'],
    ['www.youtube.com/playlist?list=PL123', 'https://www.youtube.com/playlist?list=PL123'],
    [
      'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?start=9',
      'https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=9'
    ]
  ])('%s', (text, link) => expect(playerLink(text)).toBe(link))

  it.each([
    'piano and jazz',
    'https://example.com/watch?v=aqz-KE-bpKQ',
    'https://youtube.com.example.com/watch?v=aqz-KE-bpKQ',
    'https://notyoutube.com/watch?v=aqz-KE-bpKQ',
    'https://youtube.com@example.com/watch?v=aqz-KE-bpKQ',
    'https://www.youtube.com/redirect?q=https://example.com',
    'https://www.youtube.com/watch?v=../../x',
    'javascript:alert(1)//youtube.com'
  ])('refuses %s', (text) => expect(playerLink(text)).toBeNull())
})

it('sends only what plays to the player', () => {
  expect(isPlayableLink('https://www.youtube.com/watch?v=aqz-KE-bpKQ')).toBe(true)
  expect(isPlayableLink('https://www.youtube.com/')).toBe(false)
  expect(isPlayableLink('https://www.youtube.com/@blender')).toBe(false)
})

describe('isPlayerPage', () => {
  it.each([
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    'https://accounts.google.com/v3/signin/identifier',
    'https://accounts.google.nl/accounts/SetSID',
    'https://accounts.google.co.uk/accounts/SetSID',
    'https://accounts.youtube.com/accounts/SetSID'
  ])('stays for %s', (address) => expect(isPlayerPage(address)).toBe(true))

  it.each([
    'http://www.youtube.com/',
    'https://www.youtube.com:8443/',
    'https://accounts.google.com.example.com/',
    'https://accounts.google.example/',
    'https://www.google.com/search',
    'https://www.youtube.com/redirect?q=https://example.com',
    'file:///etc/passwd',
    'data:text/html,x'
  ])('goes to a tab for %s', (address) => expect(isPlayerPage(address)).toBe(false))
})

it('knows the page on which Google refuses this browser', () => {
  expect(isSignInRefused('https://accounts.google.com/v3/signin/rejected?rrk=46')).toBe(true)
  expect(isSignInRefused('https://accounts.google.com/v3/signin/identifier')).toBe(false)
})

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildLevelShareUrl,
  buildShareLinkOrCode,
  buildShareUrl,
  computeRoomCode,
  encodeRoomPayload,
  parseLevelParamFromUrl,
  resolveShareOrigin,
} from '../src/levels/codec.ts';
import { OFFICIAL_CHAPTERS } from '../src/levels/chapters.ts';
import { RoomEditorState } from '../src/editor/editor.ts';
import { Tile } from '../src/engine/types.ts';
import { computeRoomNemesisTrap, formatDeathCauseLabel } from '../src/ui/scorecard.ts';

describe('WS4 — Safe Share Origin Fallback & ?level Deep-Link CUJs', () => {
  it('never emits broken localhost links and uses VITE_SHARE_ORIGIN or public host when available', () => {
    const editor = new RoomEditorState();
    editor.paintCell(5, 7, Tile.GHOST_FLOOR);
    const code = computeRoomCode(editor.tiles);
    const payload = encodeRoomPayload(editor.tiles, 'Zero Localhost');

    // 1. Capacitor Android https://localhost & local Vite dev -> MUST fall back to portable code string!
    assert.equal(resolveShareOrigin(null, 'https://localhost/'), null);
    assert.equal(resolveShareOrigin(null, 'http://localhost:5173/'), null);
    assert.equal(resolveShareOrigin(null, 'http://127.0.0.1:4173/'), null);
    assert.equal(resolveShareOrigin('https://localhost', 'https://localhost/'), null);

    const localShare = buildShareLinkOrCode(code, payload, null, 'https://localhost/');
    assert.equal(localShare.isUrl, false);
    assert.ok(localShare.value.startsWith(`RIGGED:#${code}:`));
    assert.ok(!localShare.value.includes('localhost'));

    const localUrl = buildShareUrl(payload, null, 'http://localhost:5173/');
    assert.ok(!localUrl.includes('localhost'));

    // 2. Configured VITE_SHARE_ORIGIN overrides Capacitor localhost cleanly
    const prodShare = buildShareLinkOrCode(
      code,
      payload,
      'https://play.hurdlefair.com',
      'https://localhost/',
    );
    assert.equal(prodShare.isUrl, true);
    assert.equal(prodShare.value, `https://play.hurdlefair.com/?r=${payload}`);

    // 3. Hosted Firebase / public domain origin works automatically without VITE_SHARE_ORIGIN
    const hostedShare = buildShareLinkOrCode(
      code,
      payload,
      null,
      'https://hurdlefair.web.app/some-path',
    );
    assert.equal(hostedShare.isUrl, true);
    assert.equal(hostedShare.value, `https://hurdlefair.web.app/?r=${payload}`);

    // 4. Official level deep-link generator
    assert.equal(buildLevelShareUrl('ch4-1', null, 'https://localhost/'), null);
    assert.equal(
      buildLevelShareUrl('ch4-1', 'https://play.hurdlefair.com', 'https://localhost/'),
      'https://play.hurdlefair.com/?level=ch4-1',
    );
  });

  it('parses ?level=ch4-1 and resolves directly to Level 19 (Free Teaser) in OFFICIAL_CHAPTERS', () => {
    const parsedFromQuery = parseLevelParamFromUrl('?level=ch4-1');
    assert.equal(parsedFromQuery, 'ch4-1');
    assert.equal(parseLevelParamFromUrl('https://play.hurdlefair.com/?level=ch2-3&foo=1'), 'ch2-3');
    assert.equal(parseLevelParamFromUrl(''), null);

    const allRooms = OFFICIAL_CHAPTERS.flatMap((c) => c.rooms);
    const idx = allRooms.findIndex((r) => r.id === parsedFromQuery);
    assert.equal(idx, 18, 'ch4-1 must resolve to Level 19 (0-based index 18)');
    assert.equal(allRooms[idx].name, 'LEVEL 19');
  });

  it('computes friendly Nemesis Trap labels and wires 1-Tap Rage Scorecard PNG across Win, Campaign & Publish flows', () => {
    assert.equal(formatDeathCauseLabel('anvil'), 'Ceiling Slam');
    assert.equal(formatDeathCauseLabel('fake_exit'), 'Fake Exit');
    assert.equal(computeRoomNemesisTrap({}), null);
    assert.equal(
      computeRoomNemesisTrap({ spike: 2, anvil: 7, delayed_spike: 4 }),
      'Ceiling Slam (7×)',
    );

    const root = process.cwd();
    const appTs = readFileSync(resolve(root, 'src/ui/app.ts'), 'utf8');
    const bridgeTs = readFileSync(resolve(root, 'src/platform/bridge.ts'), 'utf8');
    const scorecardTs = readFileSync(resolve(root, 'src/ui/scorecard.ts'), 'utf8');

    assert.ok(bridgeTs.includes('shareImage('), 'PlatformBridge must expose shareImage()');
    assert.ok(scorecardTs.includes('1080') && scorecardTs.includes('1350'), 'Scorecard must render 1080x1350 4:5 PNG');
    assert.ok(scorecardTs.includes("BET YOU CAN'T BEAT THIS"), 'Scorecard must include challenge CTA');
    assert.ok(appTs.includes('id="btn-share-scorecard-win"'), 'Challenge/Daily win banner must include Share Scorecard button');
    assert.ok(appTs.includes('id="btn-share-level-clear"'), 'Campaign level clear pill must include Share Scorecard button');
    assert.ok(appTs.includes('id="btn-bootcamp-scorecard"'), 'Campaign Complete modal must include Share Scorecard button');
    assert.ok(
      !appTs.includes('id="btn-publish-scorecard"') &&
        appTs.includes('TEST PREVIEW PASSED') &&
        appTs.includes('!isOwnBuild && this.activeRoom.code'),
      'Creator Build/Publish and Test Preview runs must not offer Share Scorecard or record player clears',
    );
    assert.ok(appTs.includes('id="scorecard-modal"') && appTs.includes('id="btn-scorecard-share"'), 'Scorecard preview modal must display rendered PNG with 1-tap Share Image');
    assert.ok(appTs.includes('parseLevelParamFromUrl('), 'App boot flow must support ?level= deep links');

    const mainActivityJava = readFileSync(
      resolve(root, 'android/app/src/main/java/com/rigged/game/MainActivity.java'),
      'utf8',
    );
    assert.ok(
      mainActivityJava.includes('RiggedNative') &&
        mainActivityJava.includes('Intent.EXTRA_STREAM') &&
        bridgeTs.includes('RiggedNative'),
      'Android native bridge must attach real PNG/media files via FileProvider + Intent.ACTION_SEND',
    );
    assert.ok(
      mainActivityJava.includes('__RIGGED_BACK__') && appTs.includes('__RIGGED_BACK__'),
      'Android hardware/gesture Back button must route to __RIGGED_BACK__',
    );
    const privacyHtml = readFileSync(resolve(root, 'public/privacy.html'), 'utf8');
    assert.ok(privacyHtml.includes('RIGGED') && privacyHtml.includes('Delete Account'));
    assert.ok(
      !privacyHtml.includes('users/{uid}') && !privacyHtml.includes('Firestore'),
      'Privacy Policy should stay plain-English without exposing internal Firestore paths',
    );
    assert.ok(
      appTs.includes('id="btn-settings-delete-account"') &&
        appTs.includes('id="link-settings-privacy"') &&
        appTs.includes('id="privacy-modal"'),
      'Privacy Policy opens as an in-app modal so returning to RIGGED never restarts the app',
    );
    assert.ok(appTs.includes('isNativeAndroidPlatform()'), 'Native Android must guard WebView Google popup & desktop Shorts toggle');
  });
});

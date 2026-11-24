import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const appTs = readFileSync(resolve(root, 'src/ui/app.ts'), 'utf8');
const rendererTs = readFileSync(resolve(root, 'src/engine/renderer.ts'), 'utf8');
const styleCss = readFileSync(resolve(root, 'src/style.css'), 'utf8');
const androidStyles = readFileSync(
  resolve(root, 'android/app/src/main/res/values/styles.xml'),
  'utf8',
);

describe('UI & E2E CUJ Contract Guards', () => {
  it('Boot Splash: Android dark launch (#1b1613) + 1.5s animated boot splash before Home', () => {
    assert.ok(androidStyles.includes('#1b1613'), 'Android launch theme must use #1b1613 dark bg');
    assert.ok(appTs.includes('id="boot-splash"'), 'Boot splash element must exist');
    assert.ok(appTs.includes('1500'), 'Boot splash should hold for 1.5s');
    assert.ok(appTs.includes("private mode: AppMode = 'splash'"), 'App must boot into splash/home mode');
  });

  it('Home Screen: full-screen living canvas with top-right Settings + Levels/Community/Build/Inbox stack & bottom Play/How-to-Play', () => {
    assert.ok(appTs.includes('id="home-attract-canvas"'));
    assert.ok(appTs.includes('class="home-top-right-stack"'));
    assert.ok(appTs.includes('id="btn-splash-settings"'));
    assert.ok(appTs.includes('id="btn-splash-build"'));
    assert.ok(appTs.includes('id="btn-splash-inbox"'));
    assert.ok(appTs.includes('id="btn-inbox-load-code"'), 'Load Code remains accessible inside Inbox');
    assert.ok(appTs.includes('class="home-bottom-bar"'));
    assert.ok(appTs.includes('id="btn-splash-play"'));
    assert.ok(appTs.includes('id="btn-splash-howto"'));
    assert.ok(!appTs.includes('id="splash-progress-pill"'), 'No X/6 bootcamp pill on Home Screen');
  });

  it('Trap Guide isolation: hidden on Home/Play How-to-Play and accessible only in BUILD mode', () => {
    assert.ok(
      appTs.includes("this.openGuideModal('howto', 0, false)"),
      'Home screen How to Play must pass allowTraps=false',
    );
    assert.ok(
      appTs.includes("this.openGuideModal('traps', 0, true)"),
      'Builder Trap Guide must pass allowTraps=true',
    );
    assert.ok(
      appTs.includes("this.els.guideTabsWrap.classList.add('hidden')"),
      'Tab switcher must stay hidden so Trap Guide never leaks onto Home/Play guide',
    );
  });

  it('Build Mode CUJ: HOME button, no dustbin clear button, persistent non-dismissible guide, and Base Layout Picker', () => {
    assert.ok(appTs.includes('id="btn-editor-home"'), 'Builder must show HOME button');
    assert.ok(!appTs.includes('id="btn-editor-play"'), 'Builder must not show PLAY button');
    assert.ok(!appTs.includes('id="btn-editor-clear"'), 'Dustbin clear button must be removed');
    assert.ok(
      appTs.includes('<div class="editor-coach" id="editor-coach">'),
      'Builder Quick Guide must be visible by default without hidden class',
    );
    assert.ok(
      !appTs.includes('btn-coach-dismiss'),
      'Builder Quick Guide must not have a dismiss/remove button',
    );
    assert.ok(
      !appTs.includes('dismissBuilderCoach'),
      'Builder Quick Guide must never auto-dismiss while building',
    );
    assert.ok(appTs.includes('id="layout-picker-modal"'), 'Base Layout Picker modal must exist');
    assert.ok(appTs.includes('id="btn-editor-layout"'), 'Switch Layout button must exist in Builder');
    assert.ok(
      appTs.includes('id="btn-confirm-publish"') &&
        appTs.includes('private async handleConfirmPublish()'),
      'Builder must separate Verify from explicit Publish before saving to database',
    );
  });

  it('Mobile Landscape ergonomics: spaced directional arrows, status-bar safe clearance & untruncated Builder trap tooltips', () => {
    assert.ok(styleCss.includes('gap: 20px;'), 'Landscape D-pad must have generous 20px spacing');
    assert.ok(styleCss.includes('width: 68px;'), 'Landscape directional buttons must be 68px wide');
    assert.ok(
      styleCss.includes('top: max(26px, calc(env(safe-area-inset-top, 0px) + 12px));'),
      'Home top-right stack must sit safely below mobile status/notification bar in landscape',
    );
    assert.ok(
      styleCss.includes('top: max(46px, calc(env(safe-area-inset-top, 0px) + 18px));'),
      'Home top-right stack must sit safely below mobile status/notification bar in portrait',
    );
    assert.ok(
      styleCss.includes('top: max(22px, calc(env(safe-area-inset-top, 0px) + 10px));') &&
        styleCss.includes('left: max(18px, calc(env(safe-area-inset-left, 0px) + 10px));'),
      'Mobile landscape floating HUD pills must clear the top status bar and left/right screen edges',
    );
    const editorHintBlock = styleCss.slice(
      styleCss.indexOf('.app-shell.mode-editor .editor-hint'),
      styleCss.indexOf('.app-shell.mode-editor .editor-verify-cta'),
    );
    assert.ok(
      editorHintBlock.includes('white-space: normal;'),
      'Landscape Builder tooltip must wrap cleanly instead of truncating',
    );
    assert.ok(
      !editorHintBlock.includes('text-overflow: ellipsis'),
      'Landscape Builder tooltip must not clip text with ellipsis',
    );
    assert.ok(
      !appTs.includes('id="btn-shorts"') && !appTs.includes('id="btn-reel-shorts"'),
      'Desktop/Fail-Reel 9:16 Shorts frame toggle should be removed',
    );
  });

  it('Focused Gameplay HUD & Pause Menu CUJ: top-right ⏸ Pause leads to Home, zero Build/Inbox/Load clutter during play', () => {
    assert.ok(appTs.includes('id="btn-pause"'), 'Desktop/Portrait HUD must have top-right Pause button');
    assert.ok(appTs.includes('id="btn-mobile-pause"'), 'Mobile Landscape HUD must have top-right Pause button');
    assert.ok(appTs.includes('roomChipText = `LEVEL ${num}${cleared}`'), 'Gameplay HUD must display LEVEL 01 without /6 cap');
    assert.ok(appTs.includes('const showPrevArrow = showRoomArrows && this.bootcampIndex > 0'), 'Level 01 must hide backward arrow and show forward arrow only');
    assert.ok(!appTs.includes('id="btn-inbox"'), 'Gameplay HUD must not show INBOX button');
    assert.ok(!appTs.includes('id="btn-load-code"'), 'Gameplay HUD must not show LOAD button');
    assert.ok(appTs.includes('id="pause-modal"'), 'Pause modal must exist');
    assert.ok(appTs.includes('id="btn-pause-resume"'), 'Pause modal must have Resume');
    assert.ok(appTs.includes('id="btn-pause-restart"'), 'Pause modal must have Restart');
    assert.ok(appTs.includes('id="btn-pause-howto"'), 'Pause modal must have How to Play');
    assert.ok(appTs.includes('id="btn-pause-home"'), 'Pause modal must navigate back to Home Screen');
    assert.ok(!appTs.includes('id="btn-menu-build"'), 'Pause menu must not clutter gameplay with BUILD button');
    assert.ok(!appTs.includes('id="btn-menu-inbox"'), 'Pause menu must not clutter gameplay with INBOX button');
    assert.ok(!appTs.includes('id="btn-menu-load"'), 'Pause menu must not clutter gameplay with LOAD button');
  });

  it('Paused Background Stability: suppresses screen shake & interpolation jitter when modals/guide/pause are open', () => {
    assert.ok(
      rendererTs.includes("this.shakeTrauma > 0.01 && opts.mode !== 'editor' && !opts.paused"),
      'Renderer must suppress screen shake translation while paused',
    );
    assert.ok(
      appTs.includes('this.homeAttract.clearShake()'),
      'Opening guide must clear background home attract shake trauma',
    );
    assert.ok(
      appTs.includes('this.homeAttract.render(now, bgPaused ? 1 : renderAlpha, bgPaused)'),
      'Home attract background must pass paused=true and renderAlpha=1 when any overlay is open',
    );
    assert.ok(
      appTs.includes("if (gSim.status === 'playing' && gSim.tick >= rec.inputs.length)"),
      'Finished ghost replays must cleanly mark dead and snap prevX/prevY so ghosts never hover shaking mid-air',
    );
  });

  it('Seamless Guide Handoff & Bootcamp Finale CUJ: Home -> How to Play -> PLAY NOW launches gameplay; Room 06 opens celebration modal', () => {
    assert.ok(
      appTs.includes("this.guideOpenedFromHome = this.mode === 'splash'"),
      'Guide modal must track whether it was opened from Home Screen',
    );
    assert.ok(
      appTs.includes('if (launchFromHome) {\n        this.startFromSplash();'),
      'Clicking PLAY NOW from Home How-to-Play must transition directly into gameplay',
    );
    assert.ok(
      appTs.includes('id="bootcamp-complete-modal"'),
      'Bootcamp Complete celebration modal must exist for Room 06 clear',
    );
    assert.ok(appTs.includes('id="btn-bootcamp-build"'), 'Bootcamp Complete modal must link to Build Your Own Trap');
    assert.ok(appTs.includes('id="btn-bootcamp-replay"'), 'Bootcamp Complete modal must allow Replay');
    assert.ok(appTs.includes('id="btn-bootcamp-home"'), 'Bootcamp Complete modal must allow returning Home');
  });
});

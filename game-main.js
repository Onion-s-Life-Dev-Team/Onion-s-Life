// import kaplay.js
import kaplay from "https://unpkg.com/kaplay@4000.0.0-alpha.27.1/dist/kaplay.mjs"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import registerTouchControls from "./scripts/game/touchCode.js";
import { setupMobilePerformance } from "./scripts/game/performanceDirector.js";
import { setupCloudBackground } from "./scripts/game/cloudBackground.js";
import loadAssets from "./scripts/core/assets.js";
import { uiScale } from "./scripts/core/uiScale.js";
import { handleAchievementCollision, checkAchievements, hasAchievement } from "./scripts/core/achievement.js";
import { addCoin, retrieveCoins, storeCoins } from "./scripts/core/coinManager.js";
import { hasSkin, saveSkin } from "./scripts/core/skinManager.js";
import { getWinSpins, useWinSpin, addWinSpin } from './scripts/core/winSpins.js';
import { promptPackUrl, loadPack } from "./scripts/core/packHandler.js";
import { FEATURED_PACK_URLS, loadFeaturedPacks } from "./scripts/core/featuredPacks.js";
import { logger } from "./scripts/core/logger.js";
import { getCookie, setCookie, deleteCookie } from "./scripts/core/storage.js";

const SUPABASE_URL = 'https://ihrdqbqvoflutgbzhqqo.supabase.co'
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlocmRxYnF2b2ZsdXRnYnpocXFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MTYwNDI1ODIsImV4cCI6MjAzMTYxODU4Mn0.d3Vac0lv5CicW-FF_NfZ7j3BAkaXEDLctg47V64S2NE'

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

//write a function to generate a random name for the user
function randomNameGenerator() {
  var adjectives = ["Cool", "Awesome", "Rad", "Epic", "Sick", "Dope", "Sweet", "Savage", "Lit", "Fire", "Chill", "Fresh", "Funky", "Groovy", "Swag", "Wavy", "Fantastic", "Quirky", "Unique", "Pickled", "Baked", "Fried", "Sauteed", "Wonderful", "Lazy", "Salty", "Tactical"];
  var nouns = ["Onion", "Tomato", "Potato", "Carrot", "Cucumber", "Broccoli", "Lettuce", "Pepper", "Radish", "Turnip", "Pumpkin", "Squash", "Zucchini", "Eggplant", "Cabbage", "Kale", "Spinach", "Arugula", "Romaine", "Iceberg", "Endive", "Chard", "Collard", "Mustard", "Bok Choy", "Watercress", "Dandelion", "Parsley", "Cilantro", "Basil", "Mint", "Thyme", "Rosemary", "Sage", "Oregano", "Marjoram", "Chives", "Dill", "Fennel", "Lavender", "Coriander", "Tarragon", "Bay", "Lemon", "Lime", "Orange", "Grapefruit", "Pomelo", "Tangerine", "Clementine", "Mandarin", "Kumquat", "Persimmon", "Peach", "Plum", "Apricot", "Cherry", "Apple", "Pear", "Quince", "Pomegranate", "Kiwi", "Banana", "Pineapple", "Mango", "Papaya", "Guava", "Passionfruit", "Dragonfruit", "Lychee", "Rambutan", "Longan", "Durian", "Jackfruit", "Coconut", "Date", "Fig", "Olive", "Grape", "Raspberry", "Blackberry", "Blueberry", "Strawberry", "Cranberry", "Gooseberry", "Currant", "Elderberry", "Marshmellow", "Terrapin"];
  var adjective = adjectives[Math.floor(Math.random() * adjectives.length)];
  var noun = nouns[Math.floor(Math.random() * nouns.length)];
  return adjective + " " + noun;
}
var userID = randomNameGenerator();
var allUserIds = [];
var playerListVisible = false;
var playerListObjects = [];
var otherOnions = [];
var onionId = 0;
var onions = [
  "onion", "onion-beach", "onion-blue", "onion-dark", "onion-gold",
  "onion-watermelon", "onion-eggplant", "onion-magic", "onion-pumpkin", "onion-invert",
  "onion-ocean", "onion-secret"
];
const channel = supabase.channel('player_locations', {
  config: {
    presence: { userId: userID },
  },
})
const PLAYER_EVENT = 'player_moved'
var trackingLevelId = 0;
var myCoords = { x: 120, y: 40, level: trackingLevelId };
var isDeathAnimEnabled = false;
var multiplayerEnabled = true;
var canDoubleJump = false;
let funCameraMode = false;

function subscribeToChannel() {
  // Subscribe to mouse events.
  // Our second parameter filters only for mouse events.
  channel
    .on(
      'broadcast',
      { event: PLAYER_EVENT },
      (event) => { receivedOnionPosition(event) }
    )
    .on(
      'broadcast',
      { event: 'new_player' },
      (event) => { receivedNewPlayer(event) }
    )
    .on(
      'broadcast',
      { event: 'player_died' },
      (event) => { receivedDeathMessage(event) }
    )
    .on(
      'broadcast',
      { event: 'move_levels' },
      (event) => { receivedMoveLevels(event) }
    )
    .on('presence', { event: 'join' }, () => {
      printOnions(channel.presenceState())
    })
    .on('presence', { event: 'sync' }, () => {
      printOnions(channel.presenceState())

    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ userId: userID, onionId: onionId, level: trackingLevelId, x: 120, y: 40 })
      }
    })
}

subscribeToChannel();

//handle death event
function receivedDeathMessage({ payload }) {
  const { userId } = payload
  if (userId !== userID) {
    // Check if we already have a sprite for this user.
    let onion = otherOnions.find(onion => onion.userId === userId)
    if (onion) {
      destroy(onion)
      otherOnions.splice(otherOnions.indexOf(onion), 1)
    }
    printOnions(channel.presenceState())
  }
}

//handle new players
//this should also handle a received move levels inside it
//it should send a move onion position event
function receivedNewPlayer({ event, payload }) {
  receivedMoveLevels({ event, payload })
  sendOnionPosition(channel, userID, onionId, myCoords.x, myCoords.y, myCoords.level)
}

//create a function that prints all onion users
// this should add a number in the corner to display how many onions are on, and the uptime
//this could include each user
function printOnions(presences) {
  if (multiplayerEnabled) {
    allUserIds = [];
    const seenUsers = new Set();
    for (const [presenceKey, presenceValue] of Object.entries(presences ?? {})) {
      // Supabase Presence state values are arrays of metadata, while join
      // notifications may also provide a direct metadata object.
      const entries = Array.isArray(presenceValue) ? presenceValue : [presenceValue];
      for (const presence of entries) {
        if (!presence) continue;
        const userId = presence.userId ?? presenceKey;
        if (userId && presence.level != null && !seenUsers.has(userId)) {
          seenUsers.add(userId);
          allUserIds.push({ userId, level: presence.level });
        }
      }
    }
    if (playerListVisible) renderPlayerList();
  }
}

function clearPlayerList() {
  for (const object of playerListObjects) {
    if (object.exists()) destroy(object);
  }
  playerListObjects = [];
}

function renderPlayerList() {
  clearPlayerList();
  if (!playerListVisible) return;

  const panelWidth = Math.min(420, width() - 24);
  const rowHeight = 24;
  const panelHeight = Math.max(48, allUserIds.length * rowHeight + 20);
  playerListObjects.push(add([
    rect(panelWidth, panelHeight),
    pos(width() - 12, 12),
    anchor("topright"),
    color(0, 0, 0),
    opacity(0.7),
    fixed(),
    z(900),
  ]));

  allUserIds.forEach((user, index) => {
    playerListObjects.push(add([
      text(`${user.userId} - Level ${user.level}`, { size: 18, align: "left" }),
      pos(width() - panelWidth, 20 + index * rowHeight),
      anchor("topleft"),
      color(255, 255, 255),
      fixed(),
      z(901),
    ]));
  });
}



function receivedMoveLevels({ payload }) {
  const { userId, level } = payload;
  if (userId !== userID) {
    let onion = otherOnions.find(onion => onion.userId === userId);
    if (onion) {
      onion.level = level;
      // Check if the level matches the current player's level
      if (level !== trackingLevelId) {
        if (onion.exists()) {
          destroy(onion); // Remove sprite from view
        }
        otherOnions.splice(otherOnions.indexOf(onion), 1); // Remove from array
      }
    }
  }
}

function receivedOnionPosition({ payload }) {

  const { userId, onionId, x, y, level } = payload;
  if (userId !== userID) {
    let onion = otherOnions.find(onion => onion.userId === userId);
    if (level === trackingLevelId) { // Ensure the onion is in the same level
      if (!onion) {
        var onionSpriteToAdd = "onion"
        if (onions[onionId]) {
          onionSpriteToAdd = onions[onionId]
        }
        onion = add([
          sprite(onionSpriteToAdd),
          pos(x, y),
          doubleJump(),
          area(),
          body(),
          { userId, level }
        ]);
        add([
          text(onion.userId, { size: 15 }),
          pos(0, 0),
          follow(onion, vec2(0, -20)),
        ]);
        otherOnions.push(onion);
      } else {
        // alpha.25+ requires whole-Vec2 pos assignment instead of pos.x/pos.y writes
        onion.pos = vec2(x, y);

      }
    } else {
      if (onion) {
        destroy(onion); // Remove sprite from view
        otherOnions.splice(otherOnions.indexOf(onion), 1); // Remove from array
      }
    }
  }
}

// Helper function for sending our own mouse position.
let _networkFailed = false;
let _networkRetryAt = 0;
function sendOnionPosition(channel, userId, onionId, x, y, level) {
  if (multiplayerEnabled) {
    // If network previously failed, back off to avoid flooding errors
    if (_networkFailed) {
      if (Date.now() < _networkRetryAt) return;
      _networkFailed = false; // Try again
    }
    const result = channel.send({
      type: 'broadcast',
      event: PLAYER_EVENT,
      payload: { userId, onionId, x, y, level }
    });
    if (result && result.catch) {
      result.catch(() => {
        _networkFailed = true;
        _networkRetryAt = Date.now() + 10000; // Back off 10 seconds on failure
      });
    }
    return result;
  }
}
//what to do when the onion dies
function sendDeathMessage(channel, userId) {
  //clear the other onions array
  otherOnions = [];
  if (multiplayerEnabled) {
    return channel.send({
      type: 'broadcast',
      event: 'player_died',
      payload: { userId }
    })
  }
}

function sendMoveLevels(channel, userId, level) {
  if (multiplayerEnabled) {
    return channel.send({
      type: 'broadcast',
      event: 'move_levels',
      payload: { userId, level }
    })
  }
}

// send a death message when the user leaves the page
window.addEventListener('beforeunload', () => {
  sendDeathMessage(channel, userID)
  printOnions(channel.presenceState())
})

let canvasWidth = document.documentElement.clientWidth;
let canvasHeight = document.documentElement.clientHeight;
let heightStretch = 0;
if ((window.matchMedia('(display-mode: fullscreen)').matches || window.navigator.fullscreen) && navigator.userAgent.includes('Android')) {
  // Code for PWA running on Android
  heightStretch = 75;
} else if ((window.matchMedia('(display-mode: fullscreen)').matches || window.navigator.fullscreen) && navigator.userAgent.includes('CrOS')) {
  // Code for PWA running on Chrome OS
} else {
  // Code for non-PWA behavior or other platforms
}

import { LEVELS, levelConf } from './scripts/game/levels.js';
import { compileLevel, createBubbles } from "./scripts/game/levelPipeline.js";
import { createBatchedLevel } from "./scripts/game/levelTileBatcher.js";
import { detectBestProfile, applyPerformanceProfile } from "./scripts/game/performanceConfig.js";
import { setupSimpleWaterPhysics } from "./scripts/game/simpleWaterPhysics.js";
// Initialize global game config for performance system
window.gameConfig = window.gameConfig || {
  debug: false,
  performanceProfile: 'medium'
};

if (!(import.meta.env?.DEV ?? false)) {
  logger.info("How did you get here?");
}

// Apply performance profile before initializing
const detectedProfile = detectBestProfile();
logger.debug(`Using performance profile: ${detectedProfile}`);
applyPerformanceProfile(detectedProfile, window.gameConfig);

//initializing
const k = kaplay({
  background: [153, 204, 255],
  //scale: scale,
  width: canvasWidth,
  font: "apl386",
  height: 2 * Math.floor((canvasHeight + heightStretch) / 2),
  //crisp: true,
})

window.k = k;

// Destroy fallen enemies so they stop simulating once they leave the level.
// Only enemies have both a body and patrol behaviour, so only they can fall
// out of the world. Checked every 60 frames (about once a second).
const FALL_LIMIT_Y = 3000;
const FALL_CHECK_INTERVAL = 60;
let fallCheckTimer = 0;
k.onUpdate(() => {
  if (++fallCheckTimer < FALL_CHECK_INTERVAL) return;
  fallCheckTimer = 0;
  for (const enemy of k.get("enemy", { recursive: true })) {
    if (enemy.pos && enemy.pos.y > FALL_LIMIT_Y) enemy.destroy();
  }
});

// load assets
loadAssets();

add([fixed(), z(200)])
add([fixed(), z(400)])
add([fixed(), z(0)])
add([fixed(), z(800)])
add([fixed(), z(700)])

//if(savedId != null){
//  savedId = 0;
//} else {
//  highestId = getData(savedId);
//}
//}
var rEnabled = true
var lvlWidth = 0;
var offsetX = 0;
var slctId = 0;
// Set a high score cookie
function setHighLevel(score) {
  const existingHighLevel = getCookie("highLevel");
  if (!existingHighLevel || parseInt(score) > parseInt(existingHighLevel)) {
    setCookie("highLevel", score, 700);
  }
}

// Get the high score
function getHighLevel() {
  if (getCookie("highLevel") > LEVELS.length - 1) {
    return LEVELS.length - 1;
  } else {
    return getCookie("highLevel");

  }
}

var first = true;
scene("game", ({ levelId, coins } = {
  jumpCount: 0,
  levelId: 0,
  coins: 0,
  levelName: "Intro",
}) => {
  setGravity(1300)
  let playerDead = false;
  // Register clouds first: their world-space draw callback must precede the
  // level pipeline callback so terrain and game objects render over them.
  setupCloudBackground(k);
  var storedName = getCookie("name");
  if (storedName) {
    alert("Why did you make an offensive name? I'm changing it to a random name.")
    deleteCookie("name");
    //return storedName to use the custom name
    userID = randomNameGenerator();
  }

  if (first) {
    levelId = slctId;
    first = false;
    trackingLevelId = slctId;
    channel.track({ userId: userID, level: levelId })
  }
  if (!first) {
    levelId = slctId;
    trackingLevelId = slctId;
    channel.track({ userId: userID, level: levelId })
    highestId = levelId > highestId ? levelId : highestId;
  }
  if (levelId > highestId) {
    highestId = levelId;
  }

  //if(levelId > savedId) {
  //  setData(savedId, levelId)
  //}

  var isTestMode = false;
  try {
    //get the params from the url
    const urlParams = new URLSearchParams(window.location.search);
    isTestMode = urlParams.get('test') === 'true';
    //get local storage value of levelToTest
    const levelToTest = localStorage.getItem("levelToTest");
    if (levelToTest && isTestMode) {
      const level = levelToTest.split("\n");
      // Use batched level loading for better performance
      const batchedTiles = createBatchedLevel(k, level, levelConf);
      batchedTiles.forEach(components => add(components));
      levelNames.push("Custom Level");
      LEVELS.push(level);
      go("game", {
        levelId: 2,
        coins: 0,
      })
      levelId = 2;
      trackingLevelId = levelId;
      slctId = levelId
      setHighLevel(levelId)
    } else {
      //load the level
      const optimizedLevel = createBubbles(LEVELS[levelId ?? 0]);

      // Batched ground rendering (follows Kaplay optimization guide). Ground, sand
      // and water tiles are drawn and collided with as merged regions.
      logger.debug(`Loading level ${levelId} with batched ground rendering`);
      const compiled = compileLevel(k, optimizedLevel, 64);
      window.groundRenderer = compiled.groundRenderer;
      window._mergedWaterRegions = compiled.waterRegions;
      const totalTiles = compiled.groundRenderer.getStats().totalTiles;
      logger.debug(`Level compiled: ${totalTiles} render tiles -> ${compiled.collisionObjects.length} collision regions; ${compiled.waterRegions.length} water areas`);
      logger.debug(`Water regions: ${window._mergedWaterRegions.length} areas computed from level data (no game objects needed)`);

      // Strip batched tiles from the level data so addLevel doesn't process
      // hundreds of tiles that would just return null anyway
      addLevel(optimizedLevel.map(row => row.replace(/[=sw]/g, ' ')), levelConf);

    }
  } catch (error) {
    logger.error('Error in loading custom level:', error);
  }
  function sendNewPlayer() {
    // send a new player event
    if (multiplayerEnabled) {
      return channel.send({
        type: 'broadcast',
        event: 'new_player',
        payload: { userId: userID, x: 120, y: 40, level: levelId }
      })
    }
  }
  if (multiplayerEnabled) {
    printOnions(channel.presenceState())
  }
  sendNewPlayer()

  let hasFoundCoin = false;
  const music = play("OverworldlyFoe", {
    volume: 1,
    loop: true
  })

  // Temporarily disable Labyrinth optimizer
  // const labyrinthOptimizer = new LabyrinthOptimizer(k);
  // labyrinthOptimizer.initialize(levelId);
  // Performance diagnostic overlay - only when debug mode is enabled
  if (window.gameConfig?.debug) {
    logger.debug(`Level ${levelId} loaded - performance monitoring active`);

    const perfOverlay = add([
      text("", { size: 16 }),
      pos(10, 150),
      fixed(),
      z(1000),
      color(0, 255, 0)
    ]);

    let perfUpdateTimer = 0;
    onUpdate(() => {
      // Throttle overlay updates to twice per second
      perfUpdateTimer += dt();
      if (perfUpdateTimer < 0.5) return;
      perfUpdateTimer = 0;

      if (debug && debug.fps) {
        const fps = Math.round(debug.fps());
        perfOverlay.text = `FPS: ${fps}`;
        perfOverlay.color = fps < 20 ? rgb(255, 0, 0) : fps < 30 ? rgb(255, 255, 0) : rgb(0, 255, 0);
      }
    });
  }

  // add a character to screen
  const onion = add([
    // list of components
    doubleJump(),
    sprite(onions[onionId]),
    pos(120, 80),
    area(),
    body({ maxVelocity: 1000 }),
    "player", // Tag for optimizer to find player
  ])
  let onionIdFollower = null;
  if (multiplayerEnabled) {
    onionIdFollower = add([
      text(userID, { size: 15 }),
      //make it follow the onion
      pos(0, 0),
      z(1),
      follow(onion, vec2(0, -20)),
    ])
  }
  let displayLevel; // Declare displayLevel outside the if statement
  var levelNames = ["Intro", "Classic ~ 1", "Flying For Coins ~ 2",
    "Bouncy House ~ 3", "Booby Trap ~ 4", "Staircase of Doom ~ 5",
    "Boucin' Around ~ 6", "Look Out Below ~ 7", "Whoop de doo ~ 8",
    "Healthy Hurdles ~ 9", "Onion Can Fly ~ 10", "Free Fallin' ~ 11",
    "Da Brick Wall ~ 12", "Leap O' Faith ~ 13", "Descending Tomfoolery ~ 14",
    "Now this is Hard ~ 15", "DON'T GET SPIKED ~ 16", "Platform Chaos ~ 17",
    "Enter the Secret Lair ~ 18", "Secret Lair ~ 19", "Rollercoaster ~ 20",
    "Onion's got HOPS ~ 21", "Cruisin' for a Bruisin' ~ 22", "Mount Scallion ~ 23",
    "DROP ~ 24", "Tower of Pain ~ 25", "Tricky timing ~ 26", "Insane Precision ~ 27",
    "It's Not That Simple ~ 28", "It's a long drop ~ 29", "Into the Abyss ~ 30",
    "Enter the Labyrinth ~ 31", "The Labyrinth ~ 32", "Onion's Demise ~ 33",
    "The Heist ~ 34", "We're Just Getting Started ~ 35",
    "Box of Terror ~ 36", "THE CHALLENGE ~ 37", "GET DOWN ~ 38", "Zigzaggy ~ 39",
    "fR3EkKy dE3eKkKkkyYyY ~ 40", "Dodging and weaving ~ 41", "THE TUBE ~ 42",
    "Electric Boogaloo ~ 43", "Perilous Path (ChatGPT Trial 1) ~ 44",
    "Treacherous Terrains (ChatGPT Trial 2) ~ 45", "Diabolical Descent (ChatGPT Trial 3) ~ 46",
    "Inferno Maze (ChatGPT Trial 4) ~ 47", "Hell's Gauntlet (ChatGPT Trial 5) ~ 48",
    "Ghostbuster ~ 49", "⬆⬇⬆⬇ ~ 50", "Baleful Bridge ~ 51", "Baleful Canyon ~ 52", "Hangtime ~ 53",
    "Key Dodger ~ 54", "Wrestling With Problems ~ 55", "HURRY! ~ 56", "DodgeMaster ~ 57",
    "Sky Fortress ~ 58", "THE Fortress ~ 59", "Under the Sea ~ 60", "Super Sea Survivor ~ 61", "It Takes A Village ~ 62",
    "Sunset Sandstorm ~ 63"
  ];

  var notRColor = levelNames ? 255 * (levelId / levelNames.length) : 255;

  if (isTestMode) {
    displayLevel = "Custom Level"; // Assign value if in test mode
  } else if (levelNames && levelNames[levelId]) {
    displayLevel = levelNames[levelId]; // Assign value otherwise
  } else {
    displayLevel = `Level ${levelId}`; // Fallback if levelNames not available
  }

  // The rest of your code remains unchanged
  if (add([
    text(displayLevel, { size: Math.round(64 * uiScale()) }),
    color(255, 255 - notRColor, 255 - notRColor),
    fixed(),
    z(1),
    pos(40 * uiScale(), 40 * uiScale()),
  ])) {
    // Any additional logic if needed
  }

  //I now dislike lighting
  //destroy all lights
  const lights = get("lightbulb", { recursive: true });
  for (const light of lights) {
    destroy(light);
  }

  //that music annoys me
  onKeyPress('s', () => {
    if (music.paused) {
      music.play()
    } else {
      music.stop()
    }
  })
  //music.detune(-2000)
  // Function to apply random effects to the music
  function applyRandomEffects() {
    // Randomly change the music's speed
    music.speed = Math.random() * 2 + 0.5; // Adjust the range as desired
  }

  // Function to continuously apply changing effects
  let effectsInterval = null;
  function continuouslyChangeEffects() {
    // Clear any previous interval so repeated "c" presses don't stack them
    if (effectsInterval) clearInterval(effectsInterval);
    effectsInterval = setInterval(() => {
      if (music && music.paused) {
        applyRandomEffects();
      }
    }, 2000); // Adjust the interval duration as desired (in milliseconds)
  }

  // Event listener for the "c" key press
  onKeyPress("c", () => {
    if (music && music.paused) {
      applyRandomEffects();
    } else {
      applyRandomEffects();
      continuouslyChangeEffects();
    }
  });

  // Cheat: press p, then z to skip to the next level
  let cheatArmed = false;
  onKeyPress('p', () => {
    music.stop()
    cheatArmed = true
  })
  onKeyPress('z', () => {
    if (!cheatArmed) return
    cheatArmed = false
    music.stop()
    canDoubleJump = true
    if (levelId + 1 < LEVELS.length) {
      go("game", {
        levelId: levelId + 1,
        coins: coins,

      })
      levelId = levelId + 1
      trackingLevelId = levelId;
      slctId = levelId
      setHighLevel(levelId)
      channel.track({ userId: userID, level: levelId })
    } else {
      if (onion.exists()) {
        destroy(onion);
      }
      play("win")
      add([
        text("You Win!"),
        color(0, 255, 0),
        pos(onion.pos),
        anchor("center"),
      ])
      setHighLevel(levelId)

    }
  })
  onKeyPress("b", () => {
    go("title");
    music.paused = true;
  })
  onKeyDown('left', () => {
    moveOnion(true, 400)
  })
  onKeyDown('a', () => {
    moveOnion(true, 400)
  })

  const cameraSpeed = 2;
  let zoomLevel = 3;  // Start zoomed in
  let effectState = 0;
  let effectTimer = 0;

  const effects = {
    wanted: () => ({
      "u_time": time(),
      "u_radius": 32 * zoomLevel,
      "u_blur": 64,
      "u_resolution": vec2(width() - (onion.width / 2), height() - (onion.height / 2)),
      "u_mouse": vec2(width() / 2, height() / 2),
      "u_size": wave(2, 3, time() * 2),
    }),
  };

  loadShader("wanted", null, `uniform float u_radius;
uniform float u_blur;
uniform vec2 u_resolution;
uniform vec2 u_mouse;

vec4 frag(vec2 pos, vec2 uv, vec4 color, sampler2D tex) {
	if (u_radius <= 0.0) return def_frag();
	vec2 center = u_mouse / u_resolution * vec2(1, -1) + vec2(0, 1);
	float dist = distance(uv * u_resolution, center * u_resolution);
	float alpha = smoothstep(max((dist - u_radius) / u_blur, 0.0), 0.0, 1.0);
	return mix(vec4(0, 0, 0, 1), def_frag(), 1.0 - alpha);
}

`);

  let curEffect = 0;

  // Function to toggle fun camera mode
  function toggleFunCameraMode() {
    funCameraMode = !funCameraMode;
    if (funCameraMode) {
      zoomLevel = 3;
      effectState = 0;
      effectTimer = 0;
    }
  }

  // Event listener for the "e" key press
  onKeyPress("w", () => {
    toggleFunCameraMode();
  });

  // Function to apply Wanted Onion camera effects
  function applyWantedOnionEffects() {
    if (funCameraMode) {
      const t = time() * cameraSpeed;
      effectTimer += dt();

      switch (effectState) {
        case 0: // Initial zoom in
          setCamScale(vec2(zoomLevel));
          if (effectTimer > 1) { // After 1 second
            effectTimer = 0;
            effectState = 1;
          }
          break;
        case 1: // Dramatically zoom out
          zoomLevel -= dt() * 2; // Zoom out faster
          setCamScale(vec2(zoomLevel));
          if (zoomLevel < 0.5) {
            zoomLevel = 0.5;
            effectTimer = 0;
            effectState = 2;
          }
          break;
        case 2: // Spin around
          setCamPos(
            onion.pos.x + Math.sin(effectTimer * cameraSpeed) * 200,
            onion.pos.y + Math.cos(effectTimer * cameraSpeed) * 200
          );
          setCamRot(Math.sin(t) * 5);
          if (effectTimer > 2 * Math.PI / cameraSpeed) { // After one full rotation
            effectTimer = 0;
            effectState = 3;
          }
          break;
        case 3: // Zoom way back
          zoomLevel += dt() * 2; // Zoom back in faster
          setCamScale(vec2(zoomLevel));
          if (zoomLevel > 3) {
            zoomLevel = 3;
            effectTimer = 0;
            effectState = 4;
          }
          break;
        case 4: // Final state: loop back to zoom out
          effectState = 1;
          break;
      }
    } else {
      // Reset camera to default state when effect is off
      setCamScale(vec2(1));
      setCamRot(0);
      setCamPos(onion.pos);
    }
  }

  // Update the camera effects in the game loop
  onUpdate(() => {
    applyWantedOnionEffects();

    if (funCameraMode) {
      const effect = Object.keys(effects)[curEffect];
      usePostEffect(effect, effects[effect]());
    } else {
      usePostEffect(null);
    }
  });

  onion.onCollide("lightbulb", (lightbulb) => {
    destroy(lightbulb);
    toggleFunCameraMode();
  });


  onKeyDown('right', () => {
    moveOnion(false, 400)
  });
  onKeyDown('d', () => {
    moveOnion(false, 400)
  });


  function moveOnion(invert, distance) {
    if (playerDead || !onion.exists()) return;
    onion.move(invert ? -distance : distance, 0);
  }

  // Setup mobile controls (joystick + jump; DOM-level multi-touch).
  // performJump is a hoisted function declaration defined below; safe to
  // reference here because touch events only fire after scene setup.
  const touchControlsSetup = registerTouchControls({
    onion,
    moveOnion,
    performJump,
    levelId,
    setHighLevel,
    rEnabled,
    music,
    applyRandomEffects,
    continuouslyChangeEffects,
    isPlayerDead: () => playerDead,
  });

  // Setup mobile performance monitoring for touch devices
  let mobilePerformanceMonitor = null;
  if (isTouchscreen()) {
    mobilePerformanceMonitor = setupMobilePerformance(k, {
      targetFPS: 60,
      showDebugInfo: false, // Can be toggled by user
      adjustmentInterval: 5000
    });

  }

  //determine the various water areas on the map
  let waterAreas;
  if (window._mergedWaterRegions) {
    // Use pre-computed merged water regions (much faster than per-tile checks)
    waterAreas = window._mergedWaterRegions;
    logger.debug(`Water physics: using ${waterAreas.length} merged water regions`);
  } else {
    // Fallback: get water areas from individual game objects
    const water = get("water", { recursive: true });
    waterAreas = water.map(w => ({
      x: w.pos.x,
      y: w.pos.y,
      width: w.width,
      height: w.height,
    }));
  }

  // Shared jump logic — keyboard and touch controls both route through this.
  // waterAreas (above) is initialized during scene setup; touch events can
  // only fire after setup completes, so lazy reads here are safe.
  function performJump() {
    if (playerDead || !onion.exists()) return;
    play("jump");
    if (levelId == 32 && !isOnionInWater(onion, waterAreas)) {
      onion.jump();
    } else if (canDoubleJump && !isOnionInWater(onion, waterAreas)) {
      onion.doubleJump();
    }
    sendOnionPosition(channel, userID, onion.pos.x, onion.pos.y, levelId);
    myCoords = { x: onion.pos.x, y: onion.pos.y, level: levelId };
  }

  for (const jumpKey of ["up", "w", "space"]) {
    onKeyPress(jumpKey, () => performJump());
  }


  onKeyPress("f", () => {
    setFullscreen(!isFullscreen())
  })

  onKeyDown("tab", () => {
    if (playerListVisible) return;
    playerListVisible = true;
    renderPlayerList();
  })

  onKeyRelease("tab", () => {
    playerListVisible = false;
    clearPlayerList();
  })

  // Debug: Toggle performance overlay with 'h' key
  onKeyPress("h", () => {
    if (window.gameConfig) {
      window.gameConfig.debug = !window.gameConfig.debug;
      logger.info(`Debug overlay: ${window.gameConfig.debug ? 'ON' : 'OFF'}`);
      go("game", { levelId: levelId });
    }
  })

  //scrolling
  // camera follows player
  let lastNetworkUpdate = 0;
  const NETWORK_UPDATE_INTERVAL = 100; // Update position max 10 times per second

  onion.onUpdate(() => {
    setCamPos(onion.pos);

    // Throttle network updates to reduce lag
    const now = Date.now();
    if (now - lastNetworkUpdate >= NETWORK_UPDATE_INTERVAL) {
      sendOnionPosition(channel, userID, onion.pos.x, onion.pos.y, levelId);
      lastNetworkUpdate = now;
    }
  })

  //spike code
  onion.onCollide("danger", () => {
    die("hits the danger");

  })
  onion.onCollide("enemy", (a, col) => {
    // if it's not from the top, die
    if (col.isBottom()) {
      shake()
      onion.jump(1200)
      destroy(col.target)

    }
    else {
      die("collision with enemy");
    }
  })


  onion.onCollide("achievement", (achievement) => {
    if (achievement.achName && achievement.achDesc && achievement.achSprite) {
      handleAchievementCollision(onion.pos.x, onion.pos.y, levelId, achievement.achName, achievement.achDesc, achievement.achSprite);
    }
    play("score")
    destroy(achievement);


  })

  //get all achievements
  const achievements = get("achievement", { recursive: true });
  //check to see if the user has them
  achievements.forEach((achievement) => {
    if (hasAchievement(achievement.achName)) {
      destroy(achievement);
    }
  })


  // Collision responses: [tag, resetDoubleJump, resetGravity]
  for (const [tag, resetJump, resetGravity] of [
    ["ground", true, true],
    ["sand", true, true],
    ["door", false, true],
    ["enemy", false, true],
    ["left", true, true],
    ["right", true, true],
    ["water", true, false],
    ["jumpy", true, false],
    ["block", true, false],
  ]) {
    onion.onCollide(tag, () => {
      if (resetJump) canDoubleJump = true;
      if (resetGravity) setGravity(1300);
    })
  }
  onion.onCollide("winSpin", (winSpin) => {
    addWinSpin()
    destroy(winSpin)
    //print text to the screen for five seconds that you have a win spin
    const winSpinText = add([
      text("You have a Win Spin!", { align: "center", size: Math.round(30 * uiScale()) }),
      pos(width() - 475 * uiScale(), 50 * uiScale()),
      color(255, 255, 0),
      fixed(),
      z(1),
    ])
    setTimeout(() => {
      destroy(winSpinText)
    }, 5000)
  })

  //get all winspins
  // Performance optimization: Use single update for all win spins
  const winSpins = get("winSpin", { recursive: true });
  if (winSpins.length > 0) {
    let spinRotation = 0;
    onUpdate(() => {
      spinRotation += 120 * dt();
      // Update all win spins at once
      winSpins.forEach(spin => {
        if (spin.exists()) {
          spin.angle = spinRotation;
        }
      });
    });
  }

  //write a function to see if an onion is in water
  function isOnionInWater(onion, waterAreas) {
    return waterAreas.some(waterArea => {
      return onion.pos.x > waterArea.x && onion.pos.x < waterArea.x + waterArea.width && onion.pos.y > waterArea.y && onion.pos.y < waterArea.y + waterArea.height
    })
  }

  onion.onCollide("gravityreset", () => {
    setGravity(1300)
  })


  // Simple water physics with reliable escape
  if (waterAreas.length > 0) {
    logger.debug("Initializing simple water physics for this level");
    setupSimpleWaterPhysics(k, onion, waterAreas);

    // Water tiles are batched, so onCollide("water") never fires. Set
    // canDoubleJump via position-based water detection instead.
    onUpdate(() => {
      if (isOnionInWater(onion, waterAreas)) {
        canDoubleJump = true;
      }
    });
  }


  //write code so that if the d button is clicked, death animation is disabled
  onKeyPress("d", () => {
    isDeathAnimEnabled = !isDeathAnimEnabled;
  })
  var shownYouLose = false
  function die() {
    if (playerDead || !onion.exists()) return;
    playerDead = true;
    destroy(onion)
    if (onionIdFollower && onionIdFollower.exists()) {
      destroy(onionIdFollower);
    }
    shake();
    music.paused = !music.paused;
    play("death", { volume: 0.2 })
    if (shownYouLose == false) {
      shownYouLose = true
      add([
        text("You Lose", { size: Math.round(48 * uiScale()) }),
        pos(width() / 2, height() / 2 - 20 * uiScale()),
        anchor("center"),
        fixed(),
        z(1),
        color(255, 0, 0),
      ])
      // Can someone figure out how to get the pos of this correct

      add([
        text("Press 'R' to restart", { size: Math.round(30 * uiScale()) }),
        fixed(),
        pos(width() / 2, height() / 2 + 25 * uiScale()),
        anchor("center"),
        z(1),
      ])
    }
    setHighLevel(levelId);
    sendDeathMessage(channel, userID);
  }
  const score = add([
    text("Score: 0", { size: Math.round(36 * uiScale()) }), // 36 = kaplay's default text size, verified at runtime
    pos(40 * uiScale(), 115 * uiScale()),
    { value: 0 },
    fixed(),
  ])
  onion.onCollide("key", (key) => {
    //write a for loop to get all doors and remove them
    get("door", { recursive: true }).forEach((door) => {
      destroy(door)
    })

    destroy(key);
  })
  onion.onCollide("coin", (coin) => {

    play("score")
    score.value += 1
    score.text = "Score:" + score.value
    destroy(coin)

    addCoin()

    if (!hasFoundCoin && !hasAchievement("Found the first coin")) {
      handleAchievementCollision(
        onion.pos.x,
        onion.pos.y,
        levelId,
        "Found the first coin",
        "You found your first coin!",
        "coin"
      );
      hasFoundCoin = true;
    }

  })

  //define layers


  //portal code

  onion.onCollide("portal", () => {
    music.paused = !music.paused;
    play("portal")
    sendMoveLevels(channel, userID, levelId + 1)
    trackingLevelId = levelId + 1;
    const urlParams = new URLSearchParams(window.location.search);
    if (levelId + 1 < LEVELS.length && urlParams.get('test') !== 'true') {
      go("game", {
        levelId: levelId + 1,
        coins: coins,

      })
      levelId = levelId + 1
      trackingLevelId = levelId;
      slctId = levelId
      setHighLevel(levelId)
    } else {
      if (onion.exists()) {
        destroy(onion);
      }
      play("win")
      add([
        text("You Win!"),
        color(0, 255, 0),
        pos(onion.pos),
      ])
      setHighLevel(levelId)
    }
  })
  //jumpy code
  onion.onCollide("jumpy", () => {
    if (playerDead) return;
    play("jumpy")
    onion.jump(1650)
    //shake()
  })
  onion.onCollideUpdate("right", () => {
    moveOnion(false, 300)
  })
  onion.onCollideUpdate("left", () => {
    moveOnion(true, 300)

  })


  //Set a variable to move in update in onCollide, change the variable to not move in the ending collision
  onion.onCollide("stop", () => {
    onion.move(0, 0)
  })


  //if(rEnabled == true){
  onKeyPress("r", () => {
    music.stop()
    canDoubleJump = false
    // Clean up mobile controls
    if (touchControlsSetup && touchControlsSetup.destroy) {
      touchControlsSetup.destroy();
    }
    if (mobilePerformanceMonitor) {
      mobilePerformanceMonitor.destroy();
    }
    go("game", {
      levelId: levelId,
    });
    //caleb is cool
  });
  //}


});


scene("title", () => {
  if (parseInt(getHighLevel()) > 0) {
    highestId = parseInt(getHighLevel());
    slctId = parseInt(getHighLevel());
    first = false;
  } else {
    slctId = 0;
    first = true;
  }

  onKeyPress("c", () => {
    go("credits");
  })

  onKeyPress("m", () => {
    go("multiplayer");
  })
  onKeyPress("w", () => {
    go("winSpins");
  })
  onKeyPress("a", () => {
    go("achievements");
  })
  onKeyPress("n", () => {
    go("name");
  })


  var randTypo = Math.round((Math.random() * 10000))
  if (randTypo == 1337) {
    add([
      text("Oinon's Life", { size: width() / 10, align: "center" }),
      color(0, 255, 0),
      fixed(),
      anchor("center"),
      pos(width() / 2, height() * 0.10),
    ])
  } else {
    add([
      text("Onion's Life", { size: width() / 10, align: "center" }),
      //sprite("title"),
      color(91, 229, 169),
      fixed(),
      anchor("center"),
      scale(1),
      pos(width() / 2, height() * 0.10),
    ])
  }


  const startBtn = add([
    sprite("startbtn"),
    "start",
    fixed(),
    area(),
    scale(0.421875 * uiScale()),
    anchor("center"),
    pos(width() / 2, height() * 0.9),
  ])

  const lvlSelect = add([
    sprite("lvlSelect"),
    "lvlSelect",
    scale(0.421875 * uiScale()),
    fixed(),
    area(),
    anchor("center"),
    pos(width() / 2 + 300 * uiScale(), height() * 0.9),
  ])

  const skinsBtn = add([
    sprite("skinsBtn"),
    "skins",
    scale(0.421875 * uiScale()),
    fixed(),
    area(),
    anchor("center"),
    pos(width() / 2 - 300 * uiScale(), height() * 0.9),
  ])

  onClick("skins", () => {
    go("skins");
  })

  const achBtn = add([
    sprite("achBtn"),
    scale(0.421875 * uiScale()),
    "ach",
    fixed(),
    area(),
    anchor("center"),
    pos(width() / 2 - 450 * uiScale(), height() * 0.9),
  ])

  onClick("ach", () => {
    go("achievements");
  })

  add([
    sprite("winSpinBtn"),
    "winSpin",
    fixed(),
    area(),
    scale(0.421875 * uiScale()),
    anchor("center"),
    pos(width() / 2 + 450 * uiScale(), height() * 0.9),
  ])

  onClick("winSpin", () => {
    go("winSpins");
  })

  startBtn.add([
    text("PLAY", { size: 64 }),
    scale(2.37037037037),
    fixed(),
    anchor("center"),
  ])

  onClick("start", () => {
    if (!hasSkin(onions[onionId])) {
      onionId = 0;
    }
    go("game");
  })

  onKeyPress("space", () => {
    go("game");
  })

  onClick("skins", () => {
    go("skins");
  })

  onClick("lvlSelect", () => {
    go("select");
  })
  //registers touch 
  if (isTouchscreen()) {
    onTouchStart((id, pos) => {
      if (startBtn.hasPoint(pos)) {
        go("game");
      }
      if (lvlSelect.hasPoint(pos)) {
        go("select");
      }
      if (skinsBtn.hasPoint(pos)) {
        go("skins");
      }
      if (achBtn.hasPoint(pos)) {
        go("achievements");
      }
    })
  }


  add([
    // list of components
    sprite("bigonion"),
    scale(0.5 * uiScale()),
    anchor("center"),
    // +25 keeps the mascot's composition (slightly below center, overlapping
    // PLAY) proportional at every scale — the old -126 top-left offset was
    // exact center minus 25.5px.
    pos(width() / 2, height() / 2 + 25 * uiScale()),
  ])

  onKeyPress('p', () => {
    go("piracy");
  })

  onKeyPress('q', () => {
    onKeyPress('m', () => {
      onKeyPress('p', () => {
        levelId = LEVELS.length - 1;
        trackingLevelId = levelId;
        slctId = levelId;
        setHighLevel(levelId);
        channel.track({ userId: userID, level: levelId })
      })
    })
  })

})


scene("select", () => {

  if (slctId == highestId) {
    add([
      sprite("lockedarrowr"),
      scale(uiScale()),
      pos(width() * 0.65 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
    ])
    add([
      sprite("lockedarrowr"),
      scale(uiScale()),
      pos(width() * 0.8 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
    ])
  }

  onKeyPress('b', () => {
    go("title");
  })

  const levelButton = add([
    // list of components
    sprite("lvlbtn"),
    "btn",
    anchor("center"),
    scale(uiScale()),
    pos(width() / 2, height() / 2),
    area(),

  ])

  const backKeybind = add([
    sprite("keyboardB"),
    scale(uiScale()),
    pos(width() * 0.02, height() * 0.9)
  ])

  backKeybind.add([
    text("Back"),
    pos(75, 13),
  ])

  if (slctId > 9) {
    lvlWidth = 250;
    offsetX = 15;
  }
  if (slctId < 10) {
    lvlWidth = 100;
    offsetX = 0;
  }

  add([
    text(slctId, {
      size: Math.round(150 * uiScale()),
      width: lvlWidth,
      height: 180,
    }),
    anchor("center"),
    pos(width() / 2 + offsetX * uiScale(), height() / 2),
  ])
  //touchscreen
  const leftArrow = add([
    sprite("arrowl"),
    "l",

    area({ scale: 2, }),
    scale(uiScale()),
    pos(width() * 0.35 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ])
  if (slctId < highestId) {
    add([
      sprite("arrowr"),
      "r",
      area({ scale: 2, }),
      scale(uiScale()),
      pos(width() * 0.65 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
    ])
  }
  add([
    sprite("arrowl"),
    "sl",
    area({ scale: 2, }),
    scale(uiScale()),
    pos(width() * 0.2 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ])
  if (slctId < highestId) {
    add([
      sprite("arrowr"),
      "sr",
      area({ scale: 2, }),
      scale(uiScale()),
      pos(width() * 0.8 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
    ])
  }
  if (isTouchscreen()) {
    onTouchStart((id, pos) => {
      if (slctId < highestId) {
        var rightArrow = add([
          sprite("arrowr"),
          "r",
          area({ scale: 2, }),
        ])
        rightArrow.pos = vec2(width() * 0.7 - 32, height() / 2 - 64);
        if (rightArrow.hasPoint(pos)) {
          if (slctId < LEVELS.length - 1) {
            if (slctId < highestId) {
              slctId++;
              go("select");
            }
          }
        }
      }
      if (leftArrow.hasPoint(pos)) {
        if (slctId > 0) {
          slctId--;
          go("select");
        }
      }
      if (levelButton.hasPoint(pos)) {
        go("game");
      }
    })
  }

  onClick("sr", () => {
    if (slctId + 10 <= LEVELS.length - 1) {
      if (slctId + 10 <= highestId) {
        slctId += 10;
      } else {
        slctId = highestId;
      }
      go("select");
    } else {
      slctId = highestId;
      go("select");
    }
  })
  onClick("sl", () => {
    if (slctId - 10 >= 0) {
      slctId -= 10;
    } else {
      slctId = 0;
    }
    go("select");
  })

  onClick("r", () => {
    if (slctId < LEVELS.length - 1) {
      if (slctId < highestId) {
        slctId++;
        go("select");
      }
    }
  })

  onClick("b", () => {
    go("title");
  });

  onClick("l", () => {
    if (slctId > 0) {
      slctId--;
      go("select");
    }
  })

  onClick("btn", () => {
    go("game");
  })

  add([
    text("Level Select", { size: Math.round(64 * uiScale()) }),
    fixed(),
    pos(40 * uiScale(), 40 * uiScale()),
  ])
})

scene("credits", () => {
  onKeyPress('b', () => {
    go("title");
  })

  add([
    text("Credits", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.05),
  ])
  add([
    text("Neal - Lead Developer", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.35),
  ])
  add([
    text("Romeo - Lead Level Designer", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.45),
  ])
  add([
    text("Caleb - Lead UI Designer", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.55),
  ])
  add([
    text("Eli - Lead App Developer", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.65),
  ])
  add([
    text("Stanley - Lead Optimization Developer", { size: Math.round(36 * uiScale()) }),
    pos(80 * uiScale(), height() * 0.75),
  ])
})

//create a scene that allows users to change their name
//this should create an input space
//the name should be saved as a cookie! delicious!!

scene("name", () => {

  add([
    text("Name", { size: Math.round(64 * uiScale()) }),
    fixed(),
    pos(40 * uiScale(), 40 * uiScale()),
  ])

  const nameInput = add([
    // list of components
    text(""),
    pos(width() / 2 - 128 * uiScale(), height() / 2 - 128 * uiScale()),
    area(),
    fixed(),
  ])

  onMousePress(() => {
    nameInput.text = "Name";
  })

  const input = add([
    pos(40 * uiScale(), 200 * uiScale()),
    // Render text with the text() component
    text("Type! And try arrow keys!", {
      // It'll wrap to next line if the text width exceeds the width option specified here
      width: width() - 40 * 2 * uiScale(),
      // The height of character
      size: Math.round(40 * uiScale()),
      // Text alignment ("left", "center", "right", default "left")
      align: "center",
      lineSpacing: 8 * uiScale(),
      letterSpacing: 4 * uiScale(),
      // Transform each character for special effects
      transform: (idx) => ({
        color: hsl2rgb((time() * 0.2 + idx * 0.1) % 1, 0.7, 0.8),
        pos: vec2(0, wave(-4, 4, time() * 4 + idx * 0.5)),

        angle: wave(-9, 9, time() * 3 + idx),
      }),
    }),
  ]);

  // Like onKeyPressRepeat() but more suitable for text input.
  onCharInput((ch) => {
    input.text += ch;
  });

  // Like onKeyPress() but will retrigger when key is being held (which is similar to text input behavior)
  // Insert new line when user presses enter
  onKeyPressRepeat("enter", () => {
    //if the name is in the user ids, throw an error
    for (let userId of allUserIds) {
      if (userId.userId === input.text) {
        alert("Name already in use!");
        logger.warn("Name already in use!");
        return;
      }
    }

    saveName();
    go("game");
  });
  // Delete last character
  onKeyPressRepeat("backspace", () => {
    input.text = input.text.substring(0, input.text.length - 1);
  });

  //write a func that saves the name to a cookie
  function saveName() {
    //get the name from the input
    const name = input.text;
    //save the name to a cookie
    setCookie("name", name, 1000);
  }

  function getName() {
    //get the name from the cookie
    const nameSoFar = getCookie("name");
    if (nameSoFar) {
      alert("Sorry, this functionality is currently disabled due to abuse.")
      deleteCookie("name");
      //return nameSoFar to use custom name
      return randomNameGenerator();
    } else {
      return "Type to change your name!";
    }
  }

  input.text = getName();
})

scene("skins", () => {
  let coins = retrieveCoins();

  onKeyPress('b', () => {
    go("title");
  });

  add([
    text("Customization", { size: Math.round(64 * uiScale()) }),
    color(255, 255, 255),
    fixed(),
    pos(40 * uiScale(), 40 * uiScale()),
  ]);

  const backKeybind = add([
    sprite("keyboardB"),
    scale(uiScale()),
    pos(width() * 0.02, height() * 0.9)
  ]);

  backKeybind.add([
    text("Back"),
    pos(75, 13),
  ]);

  add([
    sprite("lvlbtn"),
    "btn",
    scale(uiScale()),
    pos(width() / 2 - 128 * uiScale(), height() / 2 - 128 * uiScale()),
    area(),
  ]);

  add([
    sprite("packBtn"),
    "packs",
    scale(0.421875 * uiScale()),
    fixed(),
    area(),
    anchor("center"),
    pos(width() / 2, height() * 0.9),
  ])

  onClick("packs", () => {
    go("packs");
  })

  add([
    sprite("coin"),
    scale(uiScale()),
    pos(width() * 0.8, height() * 0.05),
  ])

  add([
    text(coins, { size: Math.round(36 * uiScale()) }),
    pos(width() * 0.85, height() * 0.05),
  ])

  // Skin unlock rules: achievement-gated skins and coin-purchasable skins
  const ACHIEVEMENT_SKINS = { "onion-secret": "...", "onion-ocean": "Explored the Depths" };
  const PRICED_SKINS = { "onion-pumpkin": 750, "onion-invert": 1250 };
  var unlocked = false;
  const currentSkin = onions[onionId];
  const showOnionSprite = () => add([
    sprite(currentSkin),
    "btn",
    scale(uiScale()),
    pos(width() / 2 - 38 * uiScale(), height() / 2 - 50 * uiScale()),
    area(),
  ]);

  if (ACHIEVEMENT_SKINS[currentSkin]) {
    const required = ACHIEVEMENT_SKINS[currentSkin];
    for (let achievement of checkAchievements()) {
      if (achievement.name === required) {
        unlocked = true;
        showOnionSprite();
        saveSkin(currentSkin);
        break;
      }
    }
    if (!unlocked) {
      add([
        sprite("skinsBtn"),
        "btn",
        scale(0.421875 * uiScale()),
        pos(width() / 2, height() / 2),
        area(),
        anchor("center"),
      ]);
      add([
        text("An achievement is required...", { size: Math.round(40 * uiScale()) }),
        pos(width() / 2, height() * 0.7),
        anchor("center"),
      ]);
    }
  } else if (PRICED_SKINS[currentSkin]) {
    const price = PRICED_SKINS[currentSkin];
    unlocked = true;
    showOnionSprite();
    const actionBtn = add([
      sprite("startbtn"),
      pos(width() / 2, height() * 0.7),
      anchor("center"),
    ]);
    if (hasSkin(currentSkin)) {
      actionBtn.scale = 0.421875 * uiScale();
      actionBtn.add([
        text("Bought", { size: Math.round(64 * uiScale()) }),
        scale(2.37037037037),
        fixed(),
        anchor("center"),
      ]);
    } else {
      actionBtn.add([
        text(`$${price.toLocaleString()}`, { size: Math.round(64 * uiScale()) }),
        fixed(),
        anchor("center"),
      ]);
    }
  } else {
    unlocked = true;
    saveSkin(currentSkin);
    showOnionSprite();
  }

  add([
    sprite("arrowl"),
    "l",
    area({ scale: 2 }),
    scale(uiScale()),
    pos(width() * 0.3 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ]);

  add([
    sprite("arrowr"),
    "r",
    area({ scale: 2 }),
    scale(uiScale()),
    pos(width() * 0.7 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ]);

  onClick("r", () => {
    if (onionId == (onions.length - 1)) {
      onionId = 0;
    } else {
      onionId++;
    }
    go("skins");
  });
  onClick("l", () => {
    if (onionId == 0) {
      onionId = (onions.length - 1);
    } else {
      onionId--;
    }
    go("skins");
  });

  onClick("btn", () => {
    if (coins >= 750 && onions[onionId] == "onion-pumpkin" && !hasSkin("onion-pumpkin")) {
      saveSkin(onions[onionId]);
      storeCoins(coins - 750);
    } else if (coins >= 1250 && onions[onionId] == "onion-invert" && !hasSkin("onion-invert")) {
      saveSkin(onions[onionId]);
      storeCoins(coins - 1250);
    }
    if (!unlocked || !hasSkin(onions[onionId])) {
      onionId = 0;
    }
    go("game");
  });
});


scene("multiplayer", () => {
  onKeyPress('b', () => {
    go("title");
  })

  add([
    text("Multiplayer", { size: Math.round(120 * uiScale()) }),
    color(255, 255, 255),
    fixed(),
    pos(width() / 2 - 395 * uiScale(), height() * 0.05),
  ])

  add([
    // list of components
    sprite("lvlbtn"),
    "btn",
    scale(uiScale()),
    pos(width() / 2 - 128 * uiScale(), height() / 2 - 128 * uiScale()),
    area(),

  ])
  if (multiplayerEnabled) {
    add([
      // list of components
      text("ON", { size: Math.round(100 * uiScale()) }),
      "txt",
      pos(width() / 2 - 56 * uiScale(), height() / 2 - 34 * uiScale()),
      area(),

    ])
  } else {
    add([
      // list of components
      text("OFF", { size: Math.round(100 * uiScale()) }),
      "txt",
      pos(width() / 2 - 86 * uiScale(), height() / 2 - 34 * uiScale()),
      area(),
      "onOff"
    ])
  }

  add([
    sprite("arrowl"),
    "l",

    area({ scale: 2, }),
    scale(uiScale()),
    pos(width() * 0.3 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ])

  add([
    sprite("arrowr"),
    "r",
    area({ scale: 2, }),
    scale(uiScale()),
    pos(width() * 0.7 - 32 * uiScale(), height() / 2 - 64 * uiScale()),
  ])

  onClick("r", () => {
    multiplayerEnabled = !multiplayerEnabled;
    go("multiplayer");
  })
  onClick("l", () => {
    multiplayerEnabled = !multiplayerEnabled;
    go("multiplayer");
  })
  onClick("onOff", () => {
    go("game");
  })
})
var highestId = 0;


scene("winSpins", () => {
  const spins = getWinSpins();
  let isSpinning = false; // Flag to check if spinning is in progress
  let isPrizeReady = false; // Flag to check if prize is ready to be accepted

  add([
    text("WinSpins", { size: Math.round(64 * uiScale()) }),
    pos(40 * uiScale(), 40 * uiScale()),
  ]);

  const spinCount = add([
    text(`Available Spins: ${spins}`, { size: Math.round(48 * uiScale()) }),
    pos(40 * uiScale(), 120 * uiScale()),
  ]);

  const underPrizeBtn = add([
    sprite("lvlbtn"),
    pos(width() / 2, height() / 2),
    scale(1.15 * uiScale()),
    area(),
    anchor("center"),
    "underPrizeBtn",
  ]);

  const prizeSprite = add([
    sprite("invisdanger"),
    scale(uiScale()),
    pos(width() / 2, height() / 2),
    anchor("center"),
  ]);

  underPrizeBtn.prizeText = add([
    text("SPIN", { size: Math.round(40 * uiScale()) }),
    pos(width() / 2, height() / 2),
    anchor("center"),
  ]);

  underPrizeBtn.collectText = add([
    text("", { size: Math.round(20 * uiScale()) }),
    pos(width() / 2, height() / 2 + 40 * uiScale()),
    anchor("center"),
  ]);

  const prizes = ["coins", "skin", "winSpin"];
  const prizeSprites = ["coin", "onion-beach", "portal", "onion-blue", "onion-dark", "onion-gold", "onion-watermelon", "onion-eggplant", "onion-magic", "onion-pumpkin", "onion-invert", "onion-ocean"];
  function animateSpin(callback) {
    let index = 0;
    const animationDuration = 2000; // total duration of the animation
    const intervalDuration = 100; // interval between sprite changes
        const interval = setInterval(() => {
      prizeSprite.use(sprite(prizeSprites[index % prizeSprites.length]));
      underPrizeBtn.prizeText.text = "";
      index++;
    }, intervalDuration);

    setTimeout(() => {
      clearInterval(interval);
      callback();
    }, animationDuration);
  }

  onClick("underPrizeBtn", () => {
    if (isSpinning || isPrizeReady) return; // Prevent button action if spinning or prize is ready
    if (useWinSpin()) {
      isSpinning = true; // Set spinning flag to true
      underPrizeBtn.opacity = 0.5; // Grey out the button
      animateSpin(() => {
        const prize = prizes[Math.floor(Math.random() * prizes.length)];
        switch (prize) {
          case "coins":
            prizeSprite.use(sprite("coin"));
            underPrizeBtn.prizeText.text = "COINS";
            break;
          case "skin": {
            const skinNames = ["beach", "blue", "dark", "gold", "watermelon", "eggplant", "magic", "pumpkin", "invert", "ocean"];
            const randomSkin = "onion-" + skinNames[Math.floor(Math.random() * skinNames.length)];
            prizeSprite.use(sprite(randomSkin));
            underPrizeBtn.prizeText.text = "SKIN";
            break;
          }
          case "winSpin":
            prizeSprite.use(sprite("portal"));
            underPrizeBtn.prizeText.text = "WINSPIN";
            break;
        }
        underPrizeBtn.prizeText.pos = vec2(underPrizeBtn.prizeText.pos.x, (prizeSprite.height / 2) * uiScale() + (height() / 2) + 40 * uiScale());
        underPrizeBtn.collectText.pos = vec2(underPrizeBtn.collectText.pos.x, (prizeSprite.height / 2) * uiScale() + (height() / 2) + 80 * uiScale());
        underPrizeBtn.collectText.text = "COLLECT";
        spinCount.text = `Available Spins: ${getWinSpins()}`;
        isSpinning = false; // Reset spinning flag to false
        isPrizeReady = true; // Set prize ready flag to true
        underPrizeBtn.opacity = 1; // Restore button opacity
      });
    } else {
      alert("No WinSpins available!");
    }
  });

  onClick("underPrizeBtn", () => {
    if (!isPrizeReady) return; // Prevent accepting prize if not ready
    const prizeText = underPrizeBtn.prizeText.text;
    switch (prizeText) {
      case "COINS":
        addCoin();
        break;
      case "SKIN": {
        const skinSprite = prizeSprite.sprite;
        saveSkin(skinSprite.name);
        break;
      }
      case "WINSPIN":
        addWinSpin();
        break;
    }
    underPrizeBtn.prizeText.text = "SPIN"; // Reset button text
    underPrizeBtn.collectText.text = ""; // Reset collect text
    isPrizeReady = false; // Reset prize ready flag
  });

  onKeyPress('b', () => {
    go("title");
  });
});

scene("achievements", () => {
  onKeyPress('b', () => {
    go("title");
  })
  add([
    text("Achievements", { size: Math.round(64 * uiScale()) }),
    color(255, 255, 255),
    fixed(),
    pos(40 * uiScale(), 40 * uiScale()),
  ])
  
  //for each sprite in checkAchievements(), add a sprite with the achievement
  //add a text with the achievement name
  //add a text with the achievement description
  var index = 0
  for (let achievement of checkAchievements()) {
    var achSprite = add([
      sprite(achievement.sprite),
      scale(2 * uiScale()),
      pos((20 + (index * 150)) * uiScale(), height() / 2 - 128 * uiScale()),
    ])
    var achName = add([
      text(achievement.name, {
        width: 64 * 2 * uiScale(),
        size: Math.round(30 * uiScale()),
      }),
      pos((20 + (index * 150)) * uiScale(), achSprite.pos.y + 140 * uiScale()),
    ])
    add([
      text(achievement.description, {
        width: 64 * 2 * uiScale(),
        size: Math.round(15 * uiScale()),
      }),
      pos((20 + (index * 150)) * uiScale(), achSprite.pos.y + (160 + (achName.text.length * 10)) * uiScale()),
    ])
    index++;
  }
})

scene("packs", () => {
  let active = true;
  onSceneLeave(() => {
    active = false;
  });

  let loadedPacks = [];

  onKeyPress('b', () => {
    go("skins");
  });

  add([
    text("Featured Packs", { size: Math.round(64 * uiScale()) }),
    color(255, 255, 255),
    fixed(),
    pos(40 * uiScale(), 40 * uiScale()),
  ]);

  const backKeybind = add([
    sprite("keyboardB"),
    scale(uiScale()),
    pos(width() * 0.02, height() * 0.9)
  ]);

  backKeybind.add([
    text("Back"),
    pos(75, 13),
  ]);

  const statusText = add([
    text("Loading featured packs...", { size: Math.round(32 * uiScale()) }),
    color(255, 255, 255),
    fixed(),
    pos(40 * uiScale(), 130 * uiScale()),
  ]);

  function setStatus(message) {
    statusText.text = message;
  }

  async function applyPack(rootUrl, label) {
    loadPack(rootUrl);
    setStatus(`Applied ${label}`);
  }

  // Featured rows are created up front so their click handlers are registered with
  // the scene. Text and button state are filled in once the manifests arrive.
  const rowViews = FEATURED_PACK_URLS.map((_, index) => {
    const y = (200 + index * 140) * uiScale();
    const title = add([
      text("Loading...", { size: Math.round(32 * uiScale()), width: width() * 0.7 }),
      color(255, 255, 255),
      fixed(),
      pos(60 * uiScale(), y),
    ]);
    const desc = add([
      text("", { size: Math.round(24 * uiScale()), width: width() * 0.6 }),
      color(255, 255, 255),
      fixed(),
      pos(60 * uiScale(), y + 44 * uiScale()),
    ]);
    const buttonPos = vec2(width() * 0.85, y + 40 * uiScale());
    const applyBtn = add([
      sprite("blankBtn"),
      `packApply-${index}`,
      scale(0.421875 * uiScale()),
      fixed(),
      area(),
      anchor("center"),
      pos(buttonPos),
    ]);
    const applyLabel = add([
      text("", { size: Math.round(24 * uiScale()) }),
      fixed(),
      anchor("center"),
      pos(buttonPos),
    ]);
    return { title, desc, applyBtn, applyLabel };
  });

  FEATURED_PACK_URLS.forEach((_, index) => {
    onClick(`packApply-${index}`, () => {
      const entry = loadedPacks[index];
      if (entry && entry.manifest) {
        applyPack(entry.url, entry.manifest.name);
      }
    });
  });

  function showRow(view, entry) {
    if (entry.manifest) {
      view.title.text = `${entry.manifest.name} by ${entry.manifest.author} (v${entry.manifest.version})`;
      view.desc.text = entry.manifest.description;
      view.applyLabel.text = "APPLY";
    } else {
      view.title.text = entry.url;
      view.desc.text = "Unavailable: manifest could not be loaded";
      view.applyBtn.opacity = 0.4;
    }
  }

  loadFeaturedPacks().then((entries) => {
    if (!active) return;
    loadedPacks = entries;
    entries.forEach((entry, index) => showRow(rowViews[index], entry));
    const available = entries.filter((entry) => entry.manifest).length;
    setStatus(available > 0
      ? "Choose a pack to use!"
      : "No featured packs are available right now");
  });

  add([
    sprite("packUpBtn"),
    "packCustom",
    scale(0.421875 * uiScale()),
    fixed(),
    area(),
    anchor("center"),
    pos(width() / 2, height() * 0.9),
  ]);

  onClick("packCustom", () => {
    const rootUrl = promptPackUrl();
    if (rootUrl) applyPack(rootUrl, rootUrl);
  });
});

// if ((window.matchMedia('(display-mode: fullscreen)').matches || window.navigator.fullscreen) || (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone)) {
go("title");
// }

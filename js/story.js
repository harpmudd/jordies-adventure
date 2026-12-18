/* Every name and line of the story lives here.
   To rename the game, change DEFAULT. To try another story without changing anything, add ?story=jordie to the address. */
(function (root) {
  'use strict';
  const DEFAULT = 'thistlefoot';

  const BASE = {
    title: 'Thistlefoot',                 // the big word on the title screen
    sub: 'and the Magpie Keep',           // the ribbon under it
    page: 'Thistlefoot and the Magpie Keep',
    friend: 'Clover',
    keep: 'The Magpie Keep',              // name of the last land
    intro: 'The Magpie Baron has carried Clover off to his keep. Cross wood, down and cavern, and bring Clover home.',
    setOut: 'Clover is locked in the Magpie Keep. Head east!',
    again: 'The Baron has stolen Clover again. The way is longer now.',
    free: 'Clover is free!',
    home: 'Clover is home!',
    after: 'But magpies do not give up easily. The next journey is longer and quicker.',
    // the opening scene, one line at a time
    opening: ['A snowy evening in Acorn Hollow\u2026', 'Swoop! The Magpie Baron snatches Clover!', 'Off you go. Bring Clover home!'],
    // what the Baron calls out as each land begins
    taunts: { woods: '"You\u2019ll get lost in MY woods!"', fields: '"Mind the wind, little one!"', cavern: '"Far too dark down there for you!"', castle: '"Wipe your boots! I just polished!"' }
  };
  const STORIES = {
    thistlefoot: {},
    jordie: {
      title: 'Jordie\u2019s',
      sub: 'Adventure',
      page: 'Jordie\u2019s Adventure',
      intro: 'The Magpie Baron has carried Clover off to his keep. Jordie sets out across wood, down and cavern to bring Clover home.',
      opening: ['A snowy evening in Acorn Hollow\u2026', 'Swoop! The Magpie Baron snatches Clover!', 'Off you go, Jordie. Bring Clover home!']
    }
  };

  const asked = /[?&]story=([a-z]+)/.exec((root.location && root.location.search) || '');
  const name = asked && STORIES[asked[1]] ? asked[1] : DEFAULT;
  root.Story = Object.assign({}, BASE, STORIES[name]);
})(this);

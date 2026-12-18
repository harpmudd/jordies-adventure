/* Every name and line of the story lives here. */
(function (root) {
  'use strict';
  const STORY = {
    title: 'Jordie\u2019s',                 // the big word on the title screen
    sub: 'Adventure',           // the ribbon under it
    page: 'Jordie\u2019s Adventure',
    friend: 'Dusty',
    keep: 'The Squirrel Keep',              // name of the last land
    intro: 'The Squirrel King has carried Dusty off to the Squirrel Keep. Jordie sets out across wood, down and cavern to bring Dusty home.',
    setOut: 'Dusty is locked in the Squirrel Keep. Head east!',
    again: 'The Squirrel King has run off with Dusty again. The way is longer now.',
    free: 'Dusty is free!',
    home: 'Dusty is home!',
    after: 'But squirrels do not give up easily. The next journey is longer and quicker.',
    // the opening scene, one line at a time
    opening: ['A snowy evening in Acorn Hollow\u2026', 'Swoop! The Squirrel King snatches Dusty!', 'Off you go, Jordie. Bring Dusty home!'],
    // what the Squirrel King calls out as each land begins
    taunts: { woods: '"You\u2019ll never find my acorns!"', fields: '"Mind the wind, little one!"', cavern: '"Far too dark down there for you!"', castle: '"Wipe your boots! I just polished!"' }
  };
  root.Story = STORY;
})(this);


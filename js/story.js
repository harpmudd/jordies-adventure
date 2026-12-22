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
    again: 'The Squirrel King has snatched Dusty again! The way is harder and more dangerous now.',
    free: 'Dusty is free!',
    home: 'Dusty is home!',
    after: 'But the Squirrel King is not finished! The next journey is harder and more dangerous.',
    // the opening scene, one line at a time
    opening: ['A snowy evening in Acorn Hollow\u2026', 'Swoop! The Squirrel King snatches Dusty!', 'Off you go, Jordie. Bring Dusty home!'],
    // speech bubbles in the opening and at the rescue
    says: {
      hello: 'What a lovely evening!', reply: 'Perfect for a walk!', hark: 'Did you hear something?', mine: 'You\u2019re coming with me!', help: 'Jordie!', coming: 'I\u2019m coming, Dusty!',
      bah: 'Bah! Next time!', came: 'You came!', home: 'Let\u2019s go home.'
    },
    // what the Squirrel King calls out as each land begins
    taunts: { woods: '"You\u2019ll never find my acorns!"', fields: '"Mind the wind, little one!"', cavern: '"Far too dark down there for you!"', castle: '"Wipe your boots! I just polished!"' }
  };
  root.Story = STORY;
})(this);


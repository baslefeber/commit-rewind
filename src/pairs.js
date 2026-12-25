// What two builder types are together: one line for every pair, for the card at the end of a year that started with the link of a friend.
// Both people read the same line, so it never says who is who. The rules of the types are in builderType in src/stats.js, and a line may not claim more than those.

/** The Night Owl is night-owl in an address, and the other way around. */
export const typeSlug = (name) => name.slice(4).toLowerCase().replace(' ', '-');
export const typeOfSlug = (slug) => (Object.hasOwn(PAIRS, `${slug} ${slug}`) ? `The ${slug.split('-').map((x) => x[0].toUpperCase() + x.slice(1)).join(' ')}` : '');

/** By the slugs of the two types, in the order of the alphabet. */
export const PAIRS = {
  'builder builder': 'We looked for a strange habit in both of you and found nothing. Well done.',
  'builder early-bird': 'One of you did it before 8 am. The other did it and never mentioned the time.',
  'builder explorer': 'Ask one of you where it is. Ask the other one to build it.',
  'builder loyalist': 'One of you has a favourite project. The other says they are all fine.',
  'builder night-owl': 'One of you works normal hours. The other has heard of them.',
  'builder regular': 'One of you has a streak. The other has dinner plans.',
  'builder starter': 'One of you opens the new folder. The other quietly puts something in it.',
  'builder weekender': 'One of you is saving it for Saturday. The other already did it on Tuesday.',
  'early-bird early-bird': 'A 6 am call works for both of you. Please do not invite anybody else.',
  'early-bird explorer': 'One of you is up first, the other has been everywhere. Breakfast will take a while.',
  'early-bird loyalist': 'One of you gets up early for it. The other never left.',
  'early-bird night-owl': 'You two could share one desk and never meet.',
  'early-bird regular': 'One of you hates missing a day. The other hates missing a sunrise.',
  'early-bird starter': 'One of you keeps starting projects. The other keeps starting before breakfast.',
  'early-bird weekender': 'Saturday, 7 am. One of you picked the day, the other picked the time.',
  'explorer explorer': 'Ten or more repos each. Finding the right tab counts as teamwork.',
  'explorer loyalist': 'One of you stays in one repo. The other is in all the others.',
  'explorer night-owl': 'One of you knows every repo. The other knows what they look like at 3 am.',
  'explorer regular': 'One of you is always here. The other is always somewhere else.',
  'explorer starter': 'If a repo exists, one of you is in it. If it does not, the other is making it.',
  'explorer weekender': 'One of you has a free Saturday. The other has ten repos that need somebody.',
  'loyalist loyalist': 'Each of you has one favourite project. Dinner will be about both of them.',
  'loyalist night-owl': 'One of you stays up too late. The other stays with the same project. Nobody is leaving.',
  'loyalist regular': 'One of you keeps showing up, the other stays with one project. Marriages are built on less.',
  'loyalist starter': 'One of you collects new projects. The other found one and is staying there.',
  'loyalist weekender': 'One of you has a thing on weekends. The other has had the same thing all year.',
  'night-owl night-owl': 'You two could have a meeting at 2 am. Nobody would need an alarm.',
  'night-owl regular': 'One of you shows up day after day, the other night after night. You could run a petrol station.',
  'night-owl starter': 'One of you gets a new idea. The other is still awake to hear about it.',
  'night-owl weekender': 'One of you gives up the weekend, the other gives up the night. Somebody should water the plants.',
  'regular regular': 'Both of you kept it up for 21 days in a row. Any gym would love to have you.',
  'regular starter': 'One of you starts, the other keeps going. Put together, that is a finished project.',
  'regular weekender': 'One of you works on weekends. The other did not notice it was the weekend.',
  'starter starter': 'Ten new projects between you, at the very least. Nobody mention the old ones.',
  'starter weekender': 'One of you has a new idea, the other has a free Saturday. Careful.',
  'weekender weekender': 'You both say “have a nice weekend” and then open a laptop.',
};
/** The line about two types, by name. */
export const pairLine = (one, two) => PAIRS[[one, two].map(typeSlug).sort().join(' ')];

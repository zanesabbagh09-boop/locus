// When something has just been made here (in this tab), what was read of the site before is out of date:
// the map of everything, and the pages built from the same reading, read it again the next time they're asked.
let madeAt = 0;
export const markStale = () => {
  madeAt = Date.now();
};
export const staleSince = () => madeAt;

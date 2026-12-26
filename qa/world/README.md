# The test world

The whole site on this machine, against a database made up in memory: ten people, sixty papers, and room to break things. The live database is never reached.

    npx -y tsx qa/world/seed.ts <folder>            # once: compiles the papers (some minutes; TEX_PROFILE=<folder> keeps the engine)
    WORLD_SEED=<folder> node qa/world/api.mjs       # the database, on 127.0.0.1:54321

    # a copy of the repo without .env.local, built against it:
    export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=world-public-key SUPABASE_SERVICE_ROLE_KEY=world-service-key
    npx next build && npx next start -p 3130

    node qa/world/guard.mjs http://localhost:3130   # says which database that build uses; stops unless it's this one

`api.mjs` runs this repo's own migrations and row rules, so what it refuses the real one refuses. Any address signs in with the code 123456. Not there: Google sign-in, two-factor, email.

## For whoever plays a persona

You're one of ten people using locus (a site to write papers in LaTeX, publish them, and read other people's). Use it the way that person would, with real clicks, typing and keys, through Playwright. Then write down what happened.

- **Start every script with `enter()` from `qa/world/browser.mjs`.** It runs the guard. Never open a page any other way, never set `LOCUS_URL` to anything but `http://localhost:3130`, and never read or use `.env.local`. Port 3000 is the owner's own server on the live database, and 3122 is live too: don't touch either.
- Change nothing in the repo except your own `qa/<persona>.md`. Scripts and pictures go in the scratch folder you're given.
- Don't call `/world/reset`: others are in the same world. One browser at a time, at most two pages in it, closed when a script ends. Don't stop any process you didn't start.
- Look at your screenshots. Something that works but looks wrong or makes you hesitate is a finding.
- The first compile in a new browser downloads the TeX engine (about 17 MB): give it up to a minute.
- Before calling something a bug, do it twice, and say whether it's the site or your script. If it only fails because the test world lacks something, say so, and don't count it.
- Don't propose features the site doesn't have unless this person would really have looked for them: that's "missing".

`qa/<persona>.md`, short and plain:

    # <persona>
    What they tried, in a few lines, and whether they got there.
    ## Findings
    1. **<what's wrong>** (broken | confusing | slow | ugly | missing; high | medium | low)
       Where, the steps, what happened, what they expected. The picture's path if it helps.
    ## Fine
    What worked, in a line or two.

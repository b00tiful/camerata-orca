# Camerata for Orca

**English** · [Русский](README.ru.md) · [Français](README.fr.md)

A panel and a view for `.camerata` files that show a pixel-art guild with the tasks and statuses of agents in the open repository. All its branches share a room, and the `⑂` mark in a row shows the branch.

The full project with pictures, a demo and other ways to run it: [b00tiful/camerata](https://github.com/b00tiful/camerata).

## Installing

```bash
orca plugin install b00tiful/camerata-orca
```

On Linux the command is `orca-ide`. Orca shows the requested rights and asks you to approve them. Then pick the Camerata star in the right panel.

## How to use it

- Drag the map with the left mouse button, zoom with the wheel or click the percentage to see the whole map.
- Click “Need input” and pick a task to find the agent.
- Select a task in the list to see arcs between its agent and the agents linked to it.
- Click a hero or the pencil to change the name, craft, look, familiar, role, model and effort. A manual role wins over the automatic one. Model and effort fill gaps in Orca data.
- A hero's card has the “Assign a workplace” button. Pick one of 18 places on the map and the agent stays there. The craft does not change.
- Click the board to the left of the command table. It shows who gave work to whom, who has been busy longest and who is waiting for you.
- A marker on the edge of the map shows where an agent is waiting for an answer, even on another page. The bell on the command table leads to such agents in turn, and the map on the table opens any of the five zones.
- With several branches, each has a pennant behind the hero's shoulder and next to the name in the list.
- “Shift chronicle” by the event list shows the last day of the team as strips and a short replay.
- A narrow panel has a button for narrow mode: a small map, counters and one line per agent.
- “Task trail” leads the camera along linked assignments and stops at an agent that is waiting for you. “Quiet room” keeps one zone bright and lowers the sound.
- Click the terminal icon in a row to see the last 60 lines of the agent's screen. A right click on the row or the hero works too. The window only shows text.
- English is the default. The EN / RU / FR switch changes the language of the interface and the demo examples at once. Project names, tasks and messages from Orca stay as they are.
- Choose 48, 24, 12 or 6 frames per second, or “Still”.
- In “Auto” a day lasts 30 minutes. By hand you can choose dawn, day, golden hour, rain or night.
- The speaker button turns on the sounds of the world. Sound is off by default.
- The planet button or the stained-glass window in the library opens the archive of agents of all projects: portrait, name, project, model, effort and dates. It has search and filters.
- The list of places has the kitchen, the star archive, forest clearings and the riverbank.
- Click a robot waiter, the moon gate, the planet model in the observatory, the bellows in the forge (the hearth in other places), the cat in the library or one of the two forest clearings. A pixel frame appears around them under the pointer. These scenes are decorative.
- To try it without real sessions, press “Demo”. The wrench in the demo plays a failure and the cleaning.

The book button opens the field guide. Pick one of 72 creatures to call it into the world for 14 seconds. In “Still” the guest stays in place. Pick a frame rate to bring the animation back. The built-in pictures and sounds are generated locally.

## Team and trophies

The counters filter agents by status. Search, sorting and the choice of a branch or a model are above the list. The arrow in a card opens speech, links and events. A click on an event finds the hero.

The cup and the shelf in the hall open the history of seven days. A turn finished without an error earns an object, and another turn on the same task raises its level. Hashes of the task and the hero, the craft, time, duration, number of turns and level are stored, up to 160 records per room, without task texts. Events between two polls may be missed.

The constellation of the project is above the trophy list. A star opens a card with the hero and the chain of linked work. After 1, 5 and 12 finished tasks lanterns, pennants and a monument appear in a clearing.

Press “?” by the zoom to bring back the hidden hints. A click on the percentage shows the world with new areas in the north and south. Each place has its own panorama.

## Roles and scenes

The Orchestrator and the Advisor of your team sit at the table in the centre. Camerata chooses them by Orca roles, tags, links and the order of terminals, and remembers them for each project. If the Orchestrator is closed, another agent stands in until it returns. A courier flies to an agent when it starts working or gets a task, and returns with a report after the turn ends.

A gardener, a lamplighter, a fisher and the keeper of the library walk around the hub. They are inhabitants of the world, not agents. They and the heroes pick things up, stroke animals and stop for a chat.

Weather, animals, townsfolk, objects and the heroes' trips to the kitchen and the archive are decoration. They change no statuses or tasks and show no project documents.

## Data and rights

| Permission | Why |
| --- | --- |
| `agent:read` | The list of agents in this and other projects, and status events |
| `workspace:read` | Branches of the repository, their names and workspace changes |
| `terminal:read` | The terminal view and automatic speech |
| `storage:own` | Settings and the agent archive in the plugin's storage |

The profile is `trusted-worker`. The file `worker.ts` runs in a separate Node.js process with the rights of your user account, and the permissions in the table limit only calls to Orca. The worker does not write to terminals, does not start commands and does not use the network. For the model and reasoning effort it reads local logs of Claude Code and Codex and the database of the matching Antigravity CLI session. Without data a dash is shown.

Speech is on by default. While the panel is open, Camerata reads visible assistant messages from the logs of active Claude Code and Codex sessions, Orca statuses and, in turn, the screens of working local agents, up to 60 lines of one screen every few seconds. A filter drops commands and signs of secrets, but it can be wrong. Turn speech off with the bubble button before sharing your screen. Speech is not stored. Click a bubble to read the whole excerpt.

A terminal screen may contain passwords and keys, and Camerata does not hide them. Do not open the terminal view while sharing your screen.

If the full list of branches did not load, the panel shows the open branch and names the reason. You need Orca with Host API 1.10. The event log lives in memory only.

The panel shows only what Orca passes to it. A dash instead of a model or effort means that neither Orca data nor a session log on this computer has it. If Orca reported no link between agents, there are no arcs, and the leading pair is chosen by the order of terminals. Role, model and effort can be set in a hero's card or with tags in the task title, for example `[role:lead] [model:name] [effort:high]`. A failure is shown after a failed turn reported by Orca or with the tag `[exit:1]`. The option `--terminal-signals` exists only in the separate Linux window.

The shift chronicle keeps the time, a hash of the hero and the status of the last day in the plugin's settings, up to 480 records per room. Names of branches and tasks are not stored there.

The agent archive keeps the name, look, project, branch, program, model, effort and dates in the plugin's storage. It has no tasks, speech or session ids. To learn about agents of other projects, the worker asks Orca for their list but does not read their terminals. Only the model and effort are taken from session logs on this computer. It waits for an answer for 2.5 seconds at most and updates it every 20 seconds. Branches without open terminals are polled every 10 minutes. Orca gives a plugin up to 5 MB, enough for about 10 thousand agents.

A `.camerata` file is an entry point to the large tab, and its contents never change.

Opening `panel/index.html` outside Orca gives a local demo.

## Licence

[MIT](LICENSE). The bundled Alegreya Sans font is under the [SIL Open Font License 1.1](panel/Alegreya-LICENSE.txt).

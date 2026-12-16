# QuizCorps

A live quiz game. You make a quiz, put it on the big screen, and everyone joins on their own phone, tablet or computer.

## Run it on your Mac

1. Unzip this folder and open it in VS Code.
2. Open the Terminal in VS Code and type `npm install`, then `npm start`.
3. Make and host quizzes at http://localhost:3000/create. Players join at http://localhost:3000.

Keep the `/create` address for yourself and other hosts. The join page doesn't link to it.

To stop it, press Control + C in the Terminal.

**Testing alone?** Start a game, open a second Terminal and type `npm run bots 123456`, using the code on your screen. Twelve pretend players will join and play.

**Phones and QR codes need the live site.** The word "localhost" only works on your own Mac.
If you want to use your Mac as the server for other devices on the same Wi-Fi, open the site at your Mac's address instead, such as http://192.168.1.20:3000. You'll find the number in System Settings, Wi-Fi, Details. Then the code and QR work for everyone on that Wi-Fi.

## Put it online with Render

1. Make a new GitHub repository and upload everything in this folder except `node_modules`.
2. In Render, choose **New**, then **Web Service**, and pick that repository.
3. Build command: `npm install`. Start command: `npm start`. Instance type: Free.
4. The name you give it becomes the address, such as quizcorps.onrender.com if that's free.

The free plan sleeps when nobody is using it, so open the site a minute or two before you need it.
Updating the site on GitHub restarts it, which ends any game in progress.

## If someone disconnects

- **Players** get back in by opening the site again in the same browser. Their points are kept.
- On a different device, they join with the same name and choose "Yes, that's me".
- **New players** can join at any point. They start level with whoever is in last place.
- **If the big screen closes**, the clock stops. Open `/host` again in the same browser to carry on.
- **If the server restarts**, the big screen brings the game back by itself. A question that was cut off is asked again.

To play as several people on one computer, use a different browser or a private window for each.

## Where things are

| File | What it does |
| --- | --- |
| `server.js` | Hands out the pages and passes messages around |
| `lib/game.js` | The game rules, timing and points. Settings are at the top |
| `public/js/types.js` | Question types, answer colors and the "needs fixing" checks |
| `public/js/create.js` | Start screen and quiz editor |
| `public/js/ui.js` | Drop-down menus and the photo cropper |
| `public/js/sort.js` | Dragging questions and answers into order |
| `public/js/quizfile.js` | Reads CSVs, photos and sounds, and saves quizzes |
| `public/js/host.js` | The big screen |
| `public/js/index.js` | The join page and player screens |
| `public/js/pads.js` | The answer buttons, sliders and text boxes |
| `public/js/remote.js` | The host's phone remote |
| `public/js/stage.js` | Backgrounds, shapes, and fitting long text on the big screen |
| `public/js/critters.js` | The characters: animals, colors and extras |
| `public/js/motion.js` | The smooth movements everything uses |
| `public/js/sounds.js` | Music and sound effects |
| `public/css/base.css` | Fonts and colors |

After changing a file in `public`, refresh the page. After changing `server.js` or `lib/game.js`, stop the server and run `npm start` again.

## The CSV

Columns: `type, question, option1, option2, option3, option4, correct, time, points, photo, background, sound, rule`

- **type**: multiple, truefalse, typeanswer, slider, puzzle, match, pin, sound, zoom, tug, poll, wordcloud, scale, ranking, qa, info
- **correct**: the number of the right answer. For typed answers, the answer itself, with `|` between spellings
- **More than one right answer**: put `|` between them, like `1|3`. Add a `rule` column to say how it's scored: all, half or any
- **slider**: option1 is the lowest number, option2 the highest
- **puzzle**: write the options in the correct order. The game shuffles them
- **pin**: add the picture, then click the correct spot in the editor
- **points**: yes, double, no or bet
- **match**: write each pair as `France = Paris`. Use a photo's file name on the left to match a picture: `flag.jpg = France`
- **info**: a slide with no question. The question column is its title, and option1 is its text
- **photo**, **background** and **sound**: the file names. A photo shows on the slide, up to 4 with `|` between them. Select those files together with the CSV when you upload

Questions can be up to 250 letters and answers up to 120. Longer ones are cut, and the editor tells you which.

In Excel, save as **CSV UTF-8**, or letters like é, ñ or Ա will be lost. Google Sheets does this by itself.

## Fonts

Archivo and Noto Sans Armenian, all under the SIL Open Font License.

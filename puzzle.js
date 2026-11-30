(() => {
  const searchParams = new URLSearchParams(window.location.search);
  if (window.self !== window.top || searchParams.has("puzzle-source")) return;

  const puzzlePiece = document.createElement("button");
  puzzlePiece.className = "puzzle-tab";
  puzzlePiece.type = "button";
  puzzlePiece.setAttribute("aria-label", "Open the hidden homepage puzzle");
  puzzlePiece.innerHTML = `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 4h6a4 4 0 1 1 7 0h5a3 3 0 0 1 3 3v6a4 4 0 1 0 0 7v5a3 3 0 0 1-3 3h-6a4 4 0 1 0-7 0H7a3 3 0 0 1-3-3v-6a4 4 0 1 0 0-7V7a3 3 0 0 1 3-3Z" fill="currentColor"/>
    </svg>
    <span>Psst!</span>
  `;

  const dialog = document.createElement("dialog");
  dialog.className = "puzzle-dialog";
  dialog.setAttribute("aria-labelledby", "puzzle-title");
  dialog.innerHTML = `
    <div class="puzzle-board" role="group" aria-label="Scrambled homepage">
    </div>
    <div class="puzzle-instructions">
      <strong id="puzzle-title">The homepage got scrambled!</strong>
      <span>Slide its pieces into place to restore the page.</span>
      <span class="puzzle-moves">Moves: <span id="puzzle-move-count">0</span></span>
    </div>
  `;

  const toast = document.createElement("div");
  toast.className = "puzzle-toast";
  toast.setAttribute("role", "status");
  toast.textContent = "Page restored! You solved the homepage puzzle.";
  toast.hidden = true;

  document.body.append(puzzlePiece, dialog, toast);

  const board = dialog.querySelector(".puzzle-board");
  const moveCount = dialog.querySelector("#puzzle-move-count");
  const sourceUrl = new URL(window.location.href);
  sourceUrl.searchParams.set("puzzle-source", "1");
  const tileButtons = new Map();
  let emptyCell;
  let boardBuilt = false;
  let tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let moves = 0;
  let opening = false;
  let openTimer;
  let toastTimer;

  function isAdjacent(first, second) {
    return Math.abs(first % 3 - second % 3) +
      Math.abs(Math.floor(first / 3) - Math.floor(second / 3)) === 1;
  }

  function shuffleTiles() {
    let previousBlank = -1;
    let blank = 8;

    for (let step = 0; step < 45; step += 1) {
      const options = tiles
        .map((tile, index) => isAdjacent(index, blank) && index !== previousBlank ? index : -1)
        .filter((index) => index !== -1);
      const next = options[Math.floor(Math.random() * options.length)];
      [tiles[blank], tiles[next]] = [tiles[next], tiles[blank]];
      previousBlank = blank;
      blank = next;
    }

    if (tiles.every((tile, index) => tile === (index + 1) % 9)) {
      [tiles[blank], tiles[blank - 1]] = [tiles[blank - 1], tiles[blank]];
    }
  }

  function buildBoard() {
    emptyCell = document.createElement("div");
    emptyCell.className = "puzzle-empty";
    emptyCell.setAttribute("aria-label", "Empty space");
    board.append(emptyCell);

    for (let tile = 1; tile <= 8; tile += 1) {
      const goalIndex = tile - 1;
      const button = document.createElement("button");
      const frame = document.createElement("iframe");
      button.className = "puzzle-tile";
      button.type = "button";
      button.disabled = true;
      button.setAttribute(
        "aria-label",
        `Homepage piece ${tile}; activate to slide it into the empty space`
      );
      frame.src = sourceUrl.href;
      frame.title = `Homepage fragment ${tile}`;
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("scrolling", "no");
      frame.style.left = `${-(goalIndex % 3) * 100 / 3}vw`;
      frame.style.top = `${-Math.floor(goalIndex / 3) * 100 / 3}vh`;
      button.append(frame);
      button.addEventListener("click", () => moveTile(tiles.indexOf(tile)));
      tileButtons.set(tile, button);
      board.append(button);
    }

    boardBuilt = true;
  }

  function renderBoard(focusTile) {
    if (!boardBuilt) buildBoard();
    const blank = tiles.indexOf(0);
    emptyCell.style.gridColumn = `${blank % 3 + 1}`;
    emptyCell.style.gridRow = `${Math.floor(blank / 3) + 1}`;

    tiles.forEach((tile, index) => {
      if (tile === 0) return;
      const button = tileButtons.get(tile);
      button.style.gridColumn = `${index % 3 + 1}`;
      button.style.gridRow = `${Math.floor(index / 3) + 1}`;
      button.disabled = !isAdjacent(index, blank);
    });

    if (focusTile) tileButtons.get(focusTile).focus();
  }

  function moveTile(index) {
    const blank = tiles.indexOf(0);
    if (!isAdjacent(index, blank)) return;

    const movedTile = tiles[index];
    [tiles[index], tiles[blank]] = [tiles[blank], tiles[index]];
    moves += 1;
    moveCount.textContent = String(moves);

    if (tiles.every((tile, position) => tile === (position + 1) % 9)) {
      dialog.close();
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.hidden = true;
      }, 3500);
      return;
    }

    renderBoard(movedTile);
  }

  puzzlePiece.addEventListener("click", () => {
    if (opening || dialog.open) return;
    opening = true;
    puzzlePiece.classList.add("is-revealed");
    openTimer = setTimeout(() => {
      tiles = [1, 2, 3, 4, 5, 6, 7, 8, 0];
      moves = 0;
      moveCount.textContent = "0";
      shuffleTiles();
      renderBoard();
      dialog.showModal();
      board.querySelector(".puzzle-tile:not(:disabled)")?.focus();
    }, 260);
  });

  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
  });

  dialog.addEventListener("close", () => {
    opening = false;
    clearTimeout(openTimer);
    puzzlePiece.classList.remove("is-revealed");
    puzzlePiece.focus();
  });
})();

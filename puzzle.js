(() => {
  const searchParams = new URLSearchParams(window.location.search);
  if (window.self !== window.top || searchParams.has("puzzle-source")) return;

  const puzzlePiece = document.createElement("button");
  puzzlePiece.className = "puzzle-tab";
  puzzlePiece.type = "button";
  puzzlePiece.setAttribute("aria-label", "Open the hidden homepage jigsaw puzzle");
  puzzlePiece.innerHTML = `
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 4h6a4 4 0 1 1 7 0h5a3 3 0 0 1 3 3v6a4 4 0 1 0 0 7v5a3 3 0 0 1-3 3h-6a4 4 0 1 0-7 0H7a3 3 0 0 1-3-3v-6a4 4 0 1 0 0-7V7a3 3 0 0 1 3-3Z" fill="currentColor"/>
    </svg>
  `;

  const dialog = document.createElement("dialog");
  dialog.className = "puzzle-dialog";
  dialog.setAttribute("aria-labelledby", "puzzle-title");
  dialog.innerHTML = `
    <div class="puzzle-board" role="group" aria-label="Scrambled homepage jigsaw">
    </div>
    <div class="puzzle-instructions">
      <strong id="puzzle-title">The homepage got scrambled!</strong>
      <span>Drag the jigsaw pieces to swap them and rebuild the page.</span>
      <span>Keyboard: press Enter on one piece, then another.</span>
      <span class="puzzle-moves">Moves: <span id="puzzle-move-count">0</span></span>
      <span class="puzzle-announcement" aria-live="polite"></span>
    </div>
  `;

  const toast = document.createElement("div");
  toast.className = "puzzle-toast";
  toast.setAttribute("role", "status");
  toast.textContent = "Page restored! You solved the homepage jigsaw.";
  toast.hidden = true;

  document.body.append(puzzlePiece, dialog, toast);

  const board = dialog.querySelector(".puzzle-board");
  const moveCount = dialog.querySelector("#puzzle-move-count");
  const announcement = dialog.querySelector(".puzzle-announcement");
  const sourceUrl = new URL(window.location.href);
  sourceUrl.searchParams.set("puzzle-source", "1");
  const tileButtons = new Map();
  let tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  let moves = 0;
  let selectedTile = null;
  let opening = false;
  let openTimer;
  let toastTimer;

  function edgePath(start, end, mode) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const normalX = dy;
    const normalY = -dx;
    const point = (position, depth = 0) => {
      const x = start.x + dx * position + normalX * depth;
      const y = start.y + dy * position + normalY * depth;
      return `${x.toFixed(3)} ${y.toFixed(3)}`;
    };

    if (mode === 0) return `L ${point(1)}`;

    const depth = mode * 0.12;
    return `L ${point(0.32)} C ${point(0.36)} ${point(0.38, depth * 0.7)} ${point(0.43, depth * 0.7)} C ${point(0.46, depth * 0.7)} ${point(0.44, depth)} ${point(0.5, depth)} C ${point(0.56, depth)} ${point(0.54, depth * 0.7)} ${point(0.57, depth * 0.7)} C ${point(0.62, depth * 0.7)} ${point(0.64)} ${point(0.68)} L ${point(1)}`;
  }

  function piecePath(row, column, rightEdges, bottomEdges) {
    const topMode = row === 0 ? 0 : -bottomEdges[row - 1][column];
    const rightMode = column === 2 ? 0 : rightEdges[row][column];
    const bottomMode = row === 2 ? 0 : bottomEdges[row][column];
    const leftMode = column === 0 ? 0 : -rightEdges[row][column - 1];

    return [
      "M 0 0",
      edgePath({ x: 0, y: 0 }, { x: 1, y: 0 }, topMode),
      edgePath({ x: 1, y: 0 }, { x: 1, y: 1 }, rightMode),
      edgePath({ x: 1, y: 1 }, { x: 0, y: 1 }, bottomMode),
      edgePath({ x: 0, y: 1 }, { x: 0, y: 0 }, leftMode),
      "Z"
    ].join(" ");
  }

  function shuffleTiles() {
    for (let index = tiles.length - 1; index > 0; index -= 1) {
      const other = Math.floor(Math.random() * (index + 1));
      [tiles[index], tiles[other]] = [tiles[other], tiles[index]];
    }

    if (tiles.every((tile, index) => tile === index + 1)) {
      [tiles[0], tiles[1]] = [tiles[1], tiles[0]];
    }
  }

  function makeClipPaths() {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    const defs = document.createElementNS(namespace, "defs");
    const rightEdges = Array.from({ length: 3 }, () =>
      Array.from({ length: 2 }, () => Math.random() < 0.5 ? -1 : 1)
    );
    const bottomEdges = Array.from({ length: 2 }, () =>
      Array.from({ length: 3 }, () => Math.random() < 0.5 ? -1 : 1)
    );

    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "fixed";
    svg.style.width = "0";
    svg.style.height = "0";

    for (let tile = 1; tile <= 9; tile += 1) {
      const row = Math.floor((tile - 1) / 3);
      const column = (tile - 1) % 3;
      const clipPath = document.createElementNS(namespace, "clipPath");
      const path = document.createElementNS(namespace, "path");
      clipPath.id = `homepage-jigsaw-piece-${tile}`;
      clipPath.setAttribute("clipPathUnits", "objectBoundingBox");
      path.setAttribute("d", piecePath(row, column, rightEdges, bottomEdges));
      clipPath.append(path);
      defs.append(clipPath);
    }

    svg.append(defs);
    document.body.append(svg);
  }

  function updateSelection() {
    tileButtons.forEach((button, tile) => {
      const isSelected = tile === selectedTile;
      button.classList.toggle("is-selected", isSelected);
      button.setAttribute("aria-pressed", String(isSelected));
    });
  }

  function buildBoard() {
    makeClipPaths();

    for (let tile = 1; tile <= 9; tile += 1) {
      const goalIndex = tile - 1;
      const button = document.createElement("button");
      const frame = document.createElement("iframe");
      button.className = "puzzle-tile";
      button.type = "button";
      button.setAttribute(
        "aria-label",
        `Homepage jigsaw piece ${tile}; drag to swap it with another piece`
      );
      button.setAttribute("aria-pressed", "false");
      button.style.clipPath = `url(#homepage-jigsaw-piece-${tile})`;
      frame.src = sourceUrl.href;
      frame.title = `Homepage jigsaw piece ${tile}`;
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("scrolling", "no");
      frame.style.left = `${-(goalIndex % 3) * 100 / 3}vw`;
      frame.style.top = `${-Math.floor(goalIndex / 3) * 100 / 3}vh`;
      button.append(frame);
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        button.dataset.dragStartX = String(event.clientX);
        button.dataset.dragStartY = String(event.clientY);
        button.classList.add("is-dragging");
      });
      button.addEventListener("pointermove", (event) => {
        if (!button.hasPointerCapture(event.pointerId)) return;
        const x = event.clientX - Number(button.dataset.dragStartX);
        const y = event.clientY - Number(button.dataset.dragStartY);
        button.style.transform = `translate(${x}px, ${y}px) scale(1.04)`;
      });
      button.addEventListener("pointerup", (event) => {
        if (!button.hasPointerCapture(event.pointerId)) return;
        button.releasePointerCapture(event.pointerId);
        button.classList.remove("is-dragging");
        button.style.transform = "";
        const bounds = board.getBoundingClientRect();
        const column = Math.floor((event.clientX - bounds.left) / (bounds.width / 3));
        const row = Math.floor((event.clientY - bounds.top) / (bounds.height / 3));
        const destination = row * 3 + column;
        const start = tiles.indexOf(tile);

        if (column >= 0 && column < 3 && row >= 0 && row < 3) {
          swapPieces(start, destination, tile);
        }
      });
      button.addEventListener("pointercancel", () => {
        button.classList.remove("is-dragging");
        button.style.transform = "";
      });
      button.addEventListener("click", (event) => {
        if (event.detail !== 0) return;
        selectWithKeyboard(tile);
      });
      tileButtons.set(tile, button);
      board.append(button);
    }
  }

  function renderBoard(focusTile) {
    tiles.forEach((tile, index) => {
      const button = tileButtons.get(tile);
      button.style.gridColumn = `${index % 3 + 1}`;
      button.style.gridRow = `${Math.floor(index / 3) + 1}`;
    });
    updateSelection();
    if (focusTile) tileButtons.get(focusTile).focus();
  }

  function finishPuzzle() {
    if (!tiles.every((tile, index) => tile === index + 1)) return false;
    dialog.close();
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3500);
    return true;
  }

  function swapPieces(first, second, focusTile) {
    if (first === second) return;
    [tiles[first], tiles[second]] = [tiles[second], tiles[first]];
    moves += 1;
    moveCount.textContent = String(moves);
    selectedTile = null;
    renderBoard(focusTile);
    finishPuzzle();
  }

  function selectWithKeyboard(tile) {
    if (selectedTile === null) {
      selectedTile = tile;
      announcement.textContent = `Piece ${tile} selected. Choose another piece to swap.`;
      updateSelection();
      return;
    }
    if (selectedTile === tile) {
      selectedTile = null;
      announcement.textContent = "Selection cleared.";
      updateSelection();
      return;
    }

    const first = tiles.indexOf(selectedTile);
    const second = tiles.indexOf(tile);
    swapPieces(first, second, tile);
  }

  board.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selectedTile !== null) {
      selectedTile = null;
      announcement.textContent = "Selection cleared.";
      updateSelection();
    }
  });

  puzzlePiece.addEventListener("click", () => {
    if (opening || dialog.open) return;
    opening = true;
    puzzlePiece.classList.add("is-revealed");
    openTimer = setTimeout(() => {
      tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9];
      moves = 0;
      selectedTile = null;
      moveCount.textContent = "0";
      announcement.textContent = "";
      shuffleTiles();
      if (tileButtons.size === 0) buildBoard();
      renderBoard();
      dialog.showModal();
      board.querySelector(".puzzle-tile")?.focus();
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

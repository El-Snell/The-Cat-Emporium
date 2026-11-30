(() => {
  const searchParams = new URLSearchParams(window.location.search);
  if (window.self !== window.top || searchParams.has("puzzle-source")) return;

  const sourceDocument = document.documentElement.cloneNode(true);
  sourceDocument.querySelectorAll("script").forEach((script) => script.remove());
  sourceDocument.querySelectorAll(".puzzle-tab, .puzzle-dialog").forEach((element) => element.remove());
  const base = document.createElement("base");
  base.href = document.baseURI;
  sourceDocument.querySelector("head").prepend(base);
  const sourceMarkup = `<!doctype html>${sourceDocument.outerHTML}`;
  const columns = window.innerWidth >= window.innerHeight ? 10 : 6;
  const rows = window.innerWidth >= window.innerHeight ? 6 : 10;
  const pieceCount = columns * rows;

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
  dialog.setAttribute("aria-label", "Homepage jigsaw puzzle");
  dialog.innerHTML = `
    <div class="puzzle-board" role="group" aria-label="Scrambled homepage jigsaw">
    </div>
  `;
  document.body.append(puzzlePiece, dialog);

  const board = dialog.querySelector(".puzzle-board");
  const tileButtons = new Map();
  let tiles = Array.from({ length: pieceCount }, (_, index) => index + 1);
  const positions = new Map();
  let opening = false;
  let openTimer;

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
    const rightMode = column === columns - 1 ? 0 : rightEdges[row][column];
    const bottomMode = row === rows - 1 ? 0 : bottomEdges[row][column];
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
      const other = Math.floor(Math.random() * index);
      [tiles[index], tiles[other]] = [tiles[other], tiles[index]];
    }
  }

  function makeClipPaths() {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    const defs = document.createElementNS(namespace, "defs");
    const rightEdges = Array.from({ length: rows }, () =>
      Array.from({ length: columns - 1 }, () => Math.random() < 0.5 ? -1 : 1)
    );
    const bottomEdges = Array.from({ length: rows - 1 }, () =>
      Array.from({ length: columns }, () => Math.random() < 0.5 ? -1 : 1)
    );

    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "fixed";
    svg.style.width = "0";
    svg.style.height = "0";

    for (let tile = 1; tile <= pieceCount; tile += 1) {
      const row = Math.floor((tile - 1) / columns);
      const column = (tile - 1) % columns;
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

  function buildBoard() {
    makeClipPaths();

    const guide = document.createElement("iframe");
    guide.className = "puzzle-guide";
    guide.title = "Faint guide to the original homepage";
    guide.tabIndex = -1;
    guide.setAttribute("aria-hidden", "true");
    guide.setAttribute("scrolling", "no");
    guide.srcdoc = sourceMarkup;
    board.append(guide);

    for (let tile = 1; tile <= pieceCount; tile += 1) {
      const goalIndex = tile - 1;
      const goalRow = Math.floor(goalIndex / columns);
      const goalColumn = goalIndex % columns;
      const button = document.createElement("button");
      const frame = document.createElement("iframe");
      button.className = "puzzle-tile";
      button.type = "button";
      button.setAttribute(
        "aria-label",
        `Homepage jigsaw piece ${tile}; drag it into its matching position`
      );
      button.setAttribute("aria-disabled", "false");
      button.style.clipPath = `url(#homepage-jigsaw-piece-${tile})`;
      button.style.width = `${100 / columns}%`;
      button.style.height = `${100 / rows}%`;
      frame.srcdoc = sourceMarkup;
      frame.title = `Homepage jigsaw piece ${tile}`;
      frame.tabIndex = -1;
      frame.setAttribute("aria-hidden", "true");
      frame.setAttribute("scrolling", "no");
      frame.style.left = `${-goalColumn * 100 / columns}vw`;
      frame.style.top = `${-goalRow * 100 / rows}vh`;
      button.append(frame);
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        const position = positions.get(tile);
        if (position.placed) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        button.dataset.dragStartX = String(event.clientX);
        button.dataset.dragStartY = String(event.clientY);
        button.dataset.dragLeft = String(position.x);
        button.dataset.dragTop = String(position.y);
        button.style.zIndex = "5";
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
        const position = positions.get(tile);
        const x = Math.max(0, Math.min(100 - 100 / columns,
          Number(button.dataset.dragLeft) +
          (event.clientX - Number(button.dataset.dragStartX)) / bounds.width * 100));
        const y = Math.max(0, Math.min(100 - 100 / rows,
          Number(button.dataset.dragTop) +
          (event.clientY - Number(button.dataset.dragStartY)) / bounds.height * 100));
        const targetColumn = (tile - 1) % columns;
        const targetRow = Math.floor((tile - 1) / columns);
        const targetX = targetColumn * 100 / columns;
        const targetY = targetRow * 100 / rows;

        if (Math.abs(x - targetX) <= 35 / columns &&
            Math.abs(y - targetY) <= 35 / rows) {
          placePiece(tile);
        } else {
          position.x = x;
          position.y = y;
          button.style.zIndex = "2";
        }
        button.style.left = `${position.x}%`;
        button.style.top = `${position.y}%`;
        finishPuzzle();
      });
      button.addEventListener("pointercancel", (event) => {
        const bounds = board.getBoundingClientRect();
        const position = positions.get(tile);
        position.x = Math.max(0, Math.min(100 - 100 / columns,
          Number(button.dataset.dragLeft) +
          (event.clientX - Number(button.dataset.dragStartX)) / bounds.width * 100));
        position.y = Math.max(0, Math.min(100 - 100 / rows,
          Number(button.dataset.dragTop) +
          (event.clientY - Number(button.dataset.dragStartY)) / bounds.height * 100));
        button.style.left = `${position.x}%`;
        button.style.top = `${position.y}%`;
        button.style.zIndex = "2";
        button.classList.remove("is-dragging");
        button.style.transform = "";
      });
      button.addEventListener("click", (event) => {
        if (event.detail !== 0) return;
        placePiece(tile);
      });
      tileButtons.set(tile, button);
      board.append(button);
    }
  }

  function renderBoard(focusTile) {
    tiles.forEach((tile, index) => {
      const button = tileButtons.get(tile);
      const position = {
        x: index % columns * 100 / columns,
        y: Math.floor(index / columns) * 100 / rows,
        placed: false
      };
      positions.set(tile, position);
      button.style.left = `${position.x}%`;
      button.style.top = `${position.y}%`;
      button.style.transform = "";
      button.style.zIndex = "";
      button.classList.remove("is-placed", "is-dragging");
      button.setAttribute("aria-disabled", "false");
    });
    if (focusTile) tileButtons.get(focusTile).focus();
  }

  function finishPuzzle() {
    if (!tiles.every((tile) => positions.get(tile)?.placed)) return false;
    dialog.close();
    return true;
  }

  function placePiece(tile) {
    const position = positions.get(tile);
    if (!position || position.placed) return;
    const targetX = ((tile - 1) % columns) * 100 / columns;
    const targetY = Math.floor((tile - 1) / columns) * 100 / rows;
    position.x = targetX;
    position.y = targetY;
    position.placed = true;
    const button = tileButtons.get(tile);
    button.style.left = `${targetX}%`;
    button.style.top = `${targetY}%`;
    button.classList.add("is-placed");
    button.style.zIndex = "";
    button.setAttribute("aria-disabled", "true");
    finishPuzzle();
  }

  puzzlePiece.addEventListener("click", () => {
    if (opening || dialog.open) return;
    opening = true;
    puzzlePiece.classList.add("is-revealed");
    openTimer = setTimeout(() => {
      tiles = Array.from({ length: pieceCount }, (_, index) => index + 1);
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

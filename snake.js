import React from 'react';

const GamePlayer = ({ room, clientId, username, peers }) => {
  const [activeWorld, setActiveWorld] = React.useState(null);
  const [gameState, setGameState] = React.useState({
    snakes: {},
    food: { x: 0, y: 0 },
    gameOver: false,
  });
  const [direction, setDirection] = React.useState('right');
  const [pendingDirection, setPendingDirection] = React.useState('right');
  const canvasRef = React.useRef(null);
  const gameLoopRef = React.useRef(null);
  const [gameStarted, setGameStarted] = React.useState(false);
  const [mapData, setMapData] = React.useState(null);
  
  // Listen for navigation events
  React.useEffect(() => {
    const handleNavigate = (event) => {
      loadWorld(event.detail.worldId);
    };
    
    window.addEventListener('navigateToPlay', handleNavigate);
    
    return () => {
      window.removeEventListener('navigateToPlay', handleNavigate);
    };
  }, []);
  
  // Get active games
  const activeGames = React.useSyncExternalStore(
    room.collection('active_games').subscribe,
    room.collection('active_games').getList
  );
  
  // Get worlds
  const worlds = React.useSyncExternalStore(
    room.collection('snake_worlds').subscribe,
    room.collection('snake_worlds').getList
  );
  
  // Load world data
  const loadWorld = async (worldId) => {
    const world = worlds.find(w => w.id === worldId);
    if (world) {
      setActiveWorld(world);
      
      // Generate the map layout using LLM
      try {
        const mapLayout = await generateMapLayout(world.description);
        setMapData(mapLayout);
      } catch (error) {
        console.error('Error generating map layout:', error);
      }
    }
  };
  
  // Generate map layout using LLM
  const generateMapLayout = async (description) => {
    try {
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: `You are an AI that generates 2D game maps for a snake game. Create a JSON map that includes:
            1. Grid size (e.g., 20x20)
            2. Obstacles (array of {x, y} coordinates)
            3. Special items (array of {x, y, type} where type can be "speedBoost", "pointMultiplier", etc.)
            4. Starting positions for snakes (array of {x, y} coordinates)
            The map should be balanced for gameplay and reflect the description provided.`
          },
          {
            role: "user",
            content: `Create a snake game map based on this description: ${description}`
          }
        ],
        json: true
      });
      
      return JSON.parse(completion.content);
    } catch (error) {
      console.error('Error generating map layout:', error);
      throw error;
    }
  };
  
  // Set up game
  React.useEffect(() => {
    if (!activeWorld || !mapData) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const context = canvas.getContext('2d');
    const gridSize = mapData.gridSize || 20;
    const cellSize = Math.min(
      Math.floor((window.innerWidth * 0.9) / gridSize),
      Math.floor((window.innerHeight * 0.6) / gridSize)
    );
    
    // Set canvas size
    canvas.width = gridSize * cellSize;
    canvas.height = gridSize * cellSize;
    
    // Initialize snake
    const initialSnake = {
      body: [
        { x: 5, y: 10 },
        { x: 4, y: 10 },
        { x: 3, y: 10 }
      ],
      direction: 'right',
      color: getRandomColor(),
      score: 0
    };
    
    // Initialize game state
    setGameState({
      snakes: { [clientId]: initialSnake },
      food: generateFood(gridSize, mapData.obstacles || []),
      gameOver: false,
      gridSize,
      cellSize,
      obstacles: mapData.obstacles || [],
      specialItems: mapData.specialItems || []
    });
    
    // Listen for keyboard events
    const handleKeyDown = (e) => {
      switch (e.key) {
        case 'ArrowUp':
          if (direction !== 'down') setPendingDirection('up');
          break;
        case 'ArrowDown':
          if (direction !== 'up') setPendingDirection('down');
          break;
        case 'ArrowLeft':
          if (direction !== 'right') setPendingDirection('left');
          break;
        case 'ArrowRight':
          if (direction !== 'left') setPendingDirection('right');
          break;
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    
    // Send initial position to other players
    room.send({
      type: 'snakeInit',
      snake: initialSnake
    });
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (gameLoopRef.current) {
        cancelAnimationFrame(gameLoopRef.current);
      }
    };
  }, [activeWorld, mapData]);
  
  // Handle incoming messages
  React.useEffect(() => {
    const handleMessage = (event) => {
      const data = event.data;
      
      switch (data.type) {
        case 'snakeInit':
          setGameState(prev => ({
            ...prev,
            snakes: {
              ...prev.snakes,
              [data.clientId]: data.snake
            }
          }));
          break;
          
        case 'snakeUpdate':
          setGameState(prev => ({
            ...prev,
            snakes: {
              ...prev.snakes,
              [data.clientId]: data.snake
            }
          }));
          break;
          
        case 'foodUpdate':
          setGameState(prev => ({
            ...prev,
            food: data.food
          }));
          break;
          
        case 'gameOver':
          if (data.clientId === clientId) {
            setGameState(prev => ({
              ...prev,
              gameOver: true
            }));
          } else {
            // Remove the snake from the game
            setGameState(prev => {
              const newSnakes = { ...prev.snakes };
              delete newSnakes[data.clientId];
              return {
                ...prev,
                snakes: newSnakes
              };
            });
          }
          break;
      }
    };
    
    room.onmessage = handleMessage;
    
    return () => {
      room.onmessage = null;
    };
  }, [room, clientId]);
  
  // Game loop
  React.useEffect(() => {
    if (!gameStarted || !activeWorld || !mapData) return;
    
    const runGameLoop = () => {
      setDirection(pendingDirection);
      
      setGameState(prev => {
        if (prev.gameOver) return prev;
        
        // Deep copy of current snake
        const mySnake = JSON.parse(JSON.stringify(prev.snakes[clientId]));
        if (!mySnake) return prev;
        
        // Update snake direction
        mySnake.direction = direction;
        
        // Calculate new head position
        const head = { ...mySnake.body[0] };
        switch (mySnake.direction) {
          case 'up': head.y -= 1; break;
          case 'down': head.y += 1; break;
          case 'left': head.x -= 1; break;
          case 'right': head.x += 1; break;
        }
        
        // Check for collisions with walls
        if (
          head.x < 0 || 
          head.x >= prev.gridSize || 
          head.y < 0 || 
          head.y >= prev.gridSize
        ) {
          // Send game over message
          room.send({
            type: 'gameOver',
            clientId: clientId
          });
          
          return { ...prev, gameOver: true };
        }
        
        // Check for collisions with obstacles
        if (prev.obstacles.some(obs => obs.x === head.x && obs.y === head.y)) {
          // Send game over message
          room.send({
            type: 'gameOver',
            clientId: clientId
          });
          
          return { ...prev, gameOver: true };
        }
        
        // Check for collisions with self or other snakes
        for (const id in prev.snakes) {
          const snake = prev.snakes[id];
          for (let i = 0; i < snake.body.length; i++) {
            // Skip checking the tail when moving
            if (id === clientId && i === snake.body.length - 1) continue;
            
            if (snake.body[i].x === head.x && snake.body[i].y === head.y) {
              // Send game over message
              room.send({
                type: 'gameOver',
                clientId: clientId
              });
              
              return { ...prev, gameOver: true };
            }
          }
        }
        
        // Check for food collision
        const ateFood = head.x === prev.food.x && head.y === prev.food.y;
        
        // Update snake body
        mySnake.body.unshift(head);
        if (!ateFood) {
          mySnake.body.pop();
        } else {
          // Increase score
          mySnake.score += 1;
          
          // Generate new food
          const newFood = generateFood(prev.gridSize, prev.obstacles);
          
          // Send food update
          room.send({
            type: 'foodUpdate',
            food: newFood
          });
          
          return {
            ...prev,
            snakes: {
              ...prev.snakes,
              [clientId]: mySnake
            },
            food: newFood
          };
        }
        
        // Send snake update
        room.send({
          type: 'snakeUpdate',
          snake: mySnake
        });
        
        return {
          ...prev,
          snakes: {
            ...prev.snakes,
            [clientId]: mySnake
          }
        };
      });
      
      gameLoopRef.current = requestAnimationFrame(() => {
        setTimeout(runGameLoop, 150); // Adjust speed here
      });
    };
    
    gameLoopRef.current = requestAnimationFrame(runGameLoop);
    
    return () => {
      if (gameLoopRef.current) {
        cancelAnimationFrame(gameLoopRef.current);
      }
    };
  }, [gameStarted, direction, pendingDirection, activeWorld, mapData]);
  
  // Draw game
  React.useEffect(() => {
    if (!activeWorld || !mapData) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const context = canvas.getContext('2d');
    const { gridSize, cellSize, snakes, food, obstacles, specialItems } = gameState;
    
    // Clear canvas
    context.clearRect(0, 0, canvas.width, canvas.height);
    
    // Draw background
    context.fillStyle = '#f0f0f0';
    context.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw grid lines (optional)
    context.strokeStyle = '#ddd';
    context.lineWidth = 1;
    for (let i = 0; i <= gridSize; i++) {
      context.beginPath();
      context.moveTo(i * cellSize, 0);
      context.lineTo(i * cellSize, gridSize * cellSize);
      context.stroke();
      
      context.beginPath();
      context.moveTo(0, i * cellSize);
      context.lineTo(gridSize * cellSize, i * cellSize);
      context.stroke();
    }
    
    // Draw obstacles
    if (obstacles) {
      context.fillStyle = '#555';
      obstacles.forEach(obstacle => {
        context.fillRect(
          obstacle.x * cellSize,
          obstacle.y * cellSize,
          cellSize,
          cellSize
        );
      });
    }
    
    // Draw special items
    if (specialItems) {
      specialItems.forEach(item => {
        switch (item.type) {
          case 'speedBoost':
            context.fillStyle = '#00ff00';
            break;
          case 'pointMultiplier':
            context.fillStyle = '#ffcc00';
            break;
          default:
            context.fillStyle = '#ff00ff';
        }
        
        context.beginPath();
        context.arc(
          (item.x * cellSize) + (cellSize / 2),
          (item.y * cellSize) + (cellSize / 2),
          cellSize / 3,
          0,
          2 * Math.PI
        );
        context.fill();
      });
    }
    
    // Draw food
    context.fillStyle = '#ff0000';
    context.beginPath();
    context.arc(
      (food.x * cellSize) + (cellSize / 2),
      (food.y * cellSize) + (cellSize / 2),
      cellSize / 2,
      0,
      2 * Math.PI
    );
    context.fill();
    
    // Draw snakes
    for (const id in snakes) {
      const snake = snakes[id];
      const isCurrentPlayer = id === clientId;
      
      // Draw snake body
      snake.body.forEach((segment, index) => {
        // Head is brighter
        if (index === 0) {
          context.fillStyle = isCurrentPlayer ? '#00a800' : snake.color;
        } else {
          context.fillStyle = isCurrentPlayer ? '#008000' : lightenColor(snake.color, -20);
        }
        
        context.fillRect(
          segment.x * cellSize,
          segment.y * cellSize,
          cellSize,
          cellSize
        );
        
        // Draw eyes on head
        if (index === 0) {
          context.fillStyle = '#ffffff';
          
          // Position eyes based on direction
          switch (snake.direction) {
            case 'up':
              context.fillRect(
                (segment.x * cellSize) + (cellSize / 4),
                (segment.y * cellSize) + (cellSize / 4),
                cellSize / 6,
                cellSize / 6
              );
              context.fillRect(
                (segment.x * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                (segment.y * cellSize) + (cellSize / 4),
                cellSize / 6,
                cellSize / 6
              );
              break;
            case 'down':
              context.fillRect(
                (segment.x * cellSize) + (cellSize / 4),
                (segment.y * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                cellSize / 6,
                cellSize / 6
              );
              context.fillRect(
                (segment.x * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                (segment.y * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                cellSize / 6,
                cellSize / 6
              );
              break;
            case 'left':
              context.fillRect(
                (segment.x * cellSize) + (cellSize / 4),
                (segment.y * cellSize) + (cellSize / 4),
                cellSize / 6,
                cellSize / 6
              );
              context.fillRect(
                (segment.x * cellSize) + (cellSize / 4),
                (segment.y * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                cellSize / 6,
                cellSize / 6
              );
              break;
            case 'right':
              context.fillRect(
                (segment.x * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                (segment.y * cellSize) + (cellSize / 4),
                cellSize / 6,
                cellSize / 6
              );
              context.fillRect(
                (segment.x * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                (segment.y * cellSize) + (cellSize * 3 / 4) - (cellSize / 6),
                cellSize / 6,
                cellSize / 6
              );
              break;
          }
        }
      });
    }
    
    // Draw game over message
    if (gameState.gameOver) {
      context.fillStyle = 'rgba(0, 0, 0, 0.7)';
      context.fillRect(0, 0, canvas.width, canvas.height);
      
      context.font = '30px Arial';
      context.fillStyle = '#ffffff';
      context.textAlign = 'center';
      context.fillText('Game Over', canvas.width / 2, canvas.height / 2);
      
      const mySnake = snakes[clientId];
      if (mySnake) {
        context.font = '20px Arial';
        context.fillText(
          `Your Score: ${mySnake.score}`,
          canvas.width / 2,
          (canvas.height / 2) + 40
        );
      }
    }
  }, [gameState, activeWorld, mapData]);
  
  // Helper function to generate food
  const generateFood = (gridSize, obstacles) => {
    let newFood;
    let validPosition = false;
    
    while (!validPosition) {
      newFood = {
        x: Math.floor(Math.random() * gridSize),
        y: Math.floor(Math.random() * gridSize)
      };
      
      // Check if position is not on an obstacle
      validPosition = !obstacles.some(obs => 
        obs.x === newFood.x && obs.y === newFood.y
      );
      
      // Check if position is not on a snake
      if (validPosition && gameState.snakes) {
        for (const id in gameState.snakes) {
          const snake = gameState.snakes[id];
          if (snake.body.some(segment => 
            segment.x === newFood.x && segment.y === newFood.y
          )) {
            validPosition = false;
            break;
          }
        }
      }
    }
    
    return newFood;
  };
  
  // Helper function to get random color
  const getRandomColor = () => {
    const letters = '0123456789ABCDEF';
    let color = '#';
    for (let i = 0; i < 6; i++) {
      color += letters[Math.floor(Math.random() * 16)];
    }
    return color;
  };
  
  // Helper function to lighten or darken a color
  const lightenColor = (color, amount) => {
    let usePound = false;
    
    if (color[0] === '#') {
      color = color.slice(1);
      usePound = true;
    }
    
    const num = parseInt(color, 16);
    let r = (num >> 16) + amount;
    let g = ((num >> 8) & 0x00FF) + amount;
    let b = (num & 0x0000FF) + amount;
    
    r = Math.min(Math.max(0, r), 255);
    g = Math.min(Math.max(0, g), 255);
    b = Math.min(Math.max(0, b), 255);
    
    return (usePound ? '#' : '') + (
      (r << 16) + (g << 8) + b
    ).toString(16).padStart(6, '0');
  };
  
  // Handle direction button clicks
  const handleDirectionClick = (newDirection) => {
    switch (newDirection) {
      case 'up':
        if (direction !== 'down') setPendingDirection('up');
        break;
      case 'down':
        if (direction !== 'up') setPendingDirection('down');
        break;
      case 'left':
        if (direction !== 'right') setPendingDirection('left');
        break;
      case 'right':
        if (direction !== 'left') setPendingDirection('right');
        break;
    }
  };
  
  // Start the game
  const startGame = () => {
    setGameStarted(true);
  };
  
  // Reset the game
  const resetGame = () => {
    if (gameLoopRef.current) {
      cancelAnimationFrame(gameLoopRef.current);
    }
    
    setGameStarted(false);
    setDirection('right');
    setPendingDirection('right');
    setGameState(prev => ({
      ...prev,
      gameOver: false
    }));
    
    // Reload the world to reset
    if (activeWorld) {
      loadWorld(activeWorld.id);
    }
  };
  
  // Select a world if none is active
  const selectWorld = (worldId) => {
    loadWorld(worldId);
  };
  
  return (
    <div>
      <h2>Snake Game</h2>
      
      {!activeWorld ? (
        <div className="card">
          <h3>Select a World to Play</h3>
          {worlds.length === 0 ? (
            <p>No worlds available. Create one first!</p>
          ) : (
            <div className="gallery">
              {worlds.map(world => (
                <div key={world.id} className="world-card">
                  <img
                    src={world.imageUrl}
                    alt={world.title}
                    className="world-image"
                  />
                  <div className="world-info">
                    <h3 className="world-title">{world.title}</h3>
                    <p className="world-description">{world.description.substring(0, 100)}...</p>
                    <button 
                      className="btn" 
                      onClick={() => selectWorld(world.id)}
                    >
                      Select World
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="snake-game-container">
          <div className="world-info">
            <h3>{activeWorld.title}</h3>
          </div>
          
          <canvas ref={canvasRef} className="game-canvas"></canvas>
          
          <div className="game-controls">
            {!gameStarted && !gameState.gameOver && (
              <button className="btn" onClick={startGame}>Start Game</button>
            )}
            
            {gameState.gameOver && (
              <button className="btn" onClick={resetGame}>Play Again</button>
            )}
            
            {gameStarted && !gameState.gameOver && (
              <>
                <button className="control-btn" onClick={() => handleDirectionClick('up')}>↑</button>
                <div>
                  <button className="control-btn" onClick={() => handleDirectionClick('left')}>←</button>
                  <button className="control-btn" onClick={() => handleDirectionClick('down')}>↓</button>
                  <button className="control-btn" onClick={() => handleDirectionClick('right')}>→</button>
                </div>
              </>
            )}
          </div>
          
          <div className="player-list">
            <h4>Players ({Object.keys(peers).length})</h4>
            <ul>
              {Object.keys(peers).map(peerId => (
                <li key={peerId} className="player-item">
                  <img 
                    src={`https://images.websim.ai/avatar/${peers[peerId].username}`} 
                    alt={peers[peerId].username}
                    className="player-avatar"
                  />
                  {peers[peerId].username} {peerId === clientId ? '(You)' : ''}
                  {gameState.snakes[peerId] && ` - Score: ${gameState.snakes[peerId].score || 0}`}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

// Export components
window.GamePlayer = GamePlayer;


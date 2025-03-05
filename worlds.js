import React from 'react';

// World Creator Component
const WorldCreator = ({ room, onWorldCreated }) => {
  const [theme, setTheme] = React.useState('');
  const [environment, setEnvironment] = React.useState('');
  const [obstacles, setObstacles] = React.useState('');
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!theme || !environment || !obstacles) {
      setError('Please fill in all fields');
      return;
    }
    
    setGenerating(true);
    setError('');
    
    try {
      // Step 1: Generate the text description using LLM
      const worldPrompt = `Create a detailed description of a unique snake game world with theme: ${theme}, environment: ${environment}, and obstacles: ${obstacles}. The description should include details about the setting, the visual style, special gameplay mechanics, and what makes this world unique.`;
      
      const worldDescription = await generateWorldDescription(worldPrompt);
      
      // Step 2: Generate the image based on the description
      const imageUrl = await generateWorldImage(worldDescription);
      
      // Step 3: Save the world to the database
      await saveWorld(theme, worldDescription, imageUrl);
      
      setTheme('');
      setEnvironment('');
      setObstacles('');
      setGenerating(false);
      onWorldCreated();
      
    } catch (error) {
      console.error('Error generating world:', error);
      setError('Failed to generate world. Please try again.');
      setGenerating(false);
    }
  };
  
  // Generate world description using LLM
  const generateWorldDescription = async (prompt) => {
    try {
      const completion = await websim.chat.completions.create({
        messages: [
          {
            role: "system",
            content: "You are a creative game designer specializing in unique, visually interesting snake game worlds. Create detailed, imaginative descriptions that could be used to generate game maps."
          },
          {
            role: "user",
            content: prompt
          }
        ]
      });
      
      return completion.content;
    } catch (error) {
      console.error('Error generating description:', error);
      throw error;
    }
  };
  
  // Generate world image using LLM image generation
  const generateWorldImage = async (description) => {
    try {
      const result = await websim.imageGen({
        prompt: `Create a top-down 2D game map for a snake game based on this description: ${description}. The image should clearly show the game board, obstacles, and special elements in a colorful, game-like style.`,
        aspect_ratio: "1:1"
      });
      
      return result.url;
    } catch (error) {
      console.error('Error generating image:', error);
      throw error;
    }
  };
  
  // Save world to database
  const saveWorld = async (title, description, imageUrl) => {
    await room.collection('snake_worlds').create({
      title,
      description,
      imageUrl,
      createdAt: new Date().toISOString(),
      players: 0
    });
  };
  
  return (
    <div className="card">
      <h2>Create a New Snake World</h2>
      <p>Fill in the details below to generate a unique snake game world</p>
      
      {error && <div className="error-message">{error}</div>}
      
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label className="form-label" htmlFor="theme">Theme</label>
          <input
            type="text"
            id="theme"
            className="form-input"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder="e.g., Space, Underwater, Medieval"
            disabled={generating}
          />
        </div>
        
        <div className="form-group">
          <label className="form-label" htmlFor="environment">Environment</label>
          <input
            type="text"
            id="environment"
            className="form-input"
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            placeholder="e.g., Ice planet, Coral reef, Castle"
            disabled={generating}
          />
        </div>
        
        <div className="form-group">
          <label className="form-label" htmlFor="obstacles">Obstacles & Features</label>
          <input
            type="text"
            id="obstacles"
            className="form-input"
            value={obstacles}
            onChange={(e) => setObstacles(e.target.value)}
            placeholder="e.g., Asteroids, Bubbles, Lava pits"
            disabled={generating}
          />
        </div>
        
        <button type="submit" className="btn" disabled={generating}>
          {generating ? (
            <>
              <span className="loading-spinner"></span> Generating...
            </>
          ) : (
            'Generate World'
          )}
        </button>
      </form>
    </div>
  );
};

// World Gallery Component
const WorldGallery = ({ room }) => {
  const worlds = React.useSyncExternalStore(
    room.collection('snake_worlds').subscribe,
    room.collection('snake_worlds').getList
  );
  
  const [selectedWorld, setSelectedWorld] = React.useState(null);
  
  const handlePlayWorld = async (worldId) => {
    // Mark this world as the active world for the current user
    await room.collection('active_games').create({
      worldId,
      status: 'waiting'
    });
    
    // Navigate to the play tab
    window.dispatchEvent(new CustomEvent('navigateToPlay', { detail: { worldId } }));
  };
  
  return (
    <div>
      <h2>Snake World Gallery</h2>
      <p>Browse and play in unique snake game worlds created by the community</p>
      
      <div className="gallery">
        {worlds.length === 0 ? (
          <p>No worlds found. Be the first to create one!</p>
        ) : (
          worlds.map(world => (
            <div key={world.id} className="world-card">
              <img 
                src={world.imageUrl} 
                alt={world.title} 
                className="world-image"
                onClick={() => setSelectedWorld(world)}
              />
              <div className="world-info">
                <h3 className="world-title">{world.title}</h3>
                <p className="world-description">{world.description.substring(0, 100)}...</p>
                <div className="world-actions">
                  <button 
                    className="btn btn-secondary" 
                    onClick={() => handlePlayWorld(world.id)}
                  >
                    Play
                  </button>
                  <span>Players: {world.players || 0}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      
      {selectedWorld && (
        <div className="modal" onClick={() => setSelectedWorld(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedWorld(null)}>×</button>
            <div className="world-details">
              <h2>{selectedWorld.title}</h2>
              <img 
                src={selectedWorld.imageUrl} 
                alt={selectedWorld.title} 
                className="world-image-full"
              />
              <p>{selectedWorld.description}</p>
              <button 
                className="btn" 
                onClick={() => handlePlayWorld(selectedWorld.id)}
              >
                Play in this World
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// Export components
window.WorldCreator = WorldCreator;
window.WorldGallery = WorldGallery;


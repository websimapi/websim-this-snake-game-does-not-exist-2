import React from 'react';

const WorldDetails = ({ world, onClose, onPlay }) => {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>×</button>
        <div className="world-details">
          <h2>{world.title}</h2>
          <p>Created by: {world.username}</p>
          <img 
            src={world.imageUrl} 
            alt={world.title} 
            className="world-image-full"
          />
          <p>{world.description}</p>
          <div className="player-list">
            <h4>Active Players: {world.players || 0}</h4>
          </div>
          <button className="btn" onClick={() => onPlay(world.id)}>
            Play in this World
          </button>
        </div>
      </div>
    </div>
  );
};

// We already defined these components in worlds.js, so we don't need to redefine them
// WorldGallery and WorldCreator are already defined and exported


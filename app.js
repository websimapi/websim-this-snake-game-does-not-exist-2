import React from 'react';
import ReactDOM from 'react-dom';

const App = () => {
  const [activeTab, setActiveTab] = React.useState('gallery');
  const [room] = React.useState(() => new WebsimSocket());
  
  // Get current client info
  const clientId = room.party.client.id;
  const username = room.party.client.username;
  
  // Subscribe to peers
  const peers = React.useSyncExternalStore(
    room.party.subscribe,
    () => room.party.peers
  );
  
  return (
    <div className="container">
      <header className="app-header">
        <h1>This Snake Game Does Not Exist</h1>
        <p>Generate unique snake worlds and play with friends</p>
      </header>
      
      <div className="nav-tabs">
        <button 
          className={`nav-tab ${activeTab === 'gallery' ? 'active' : ''}`} 
          onClick={() => setActiveTab('gallery')}
        >
          Gallery
        </button>
        <button 
          className={`nav-tab ${activeTab === 'create' ? 'active' : ''}`} 
          onClick={() => setActiveTab('create')}
        >
          Create World
        </button>
        <button 
          className={`nav-tab ${activeTab === 'play' ? 'active' : ''}`} 
          onClick={() => setActiveTab('play')}
        >
          Play Game
        </button>
      </div>
      
      <div className="tab-content">
        {activeTab === 'gallery' && <WorldGallery room={room} />}
        {activeTab === 'create' && <WorldCreator room={room} onWorldCreated={() => setActiveTab('gallery')} />}
        {activeTab === 'play' && <GamePlayer room={room} clientId={clientId} username={username} peers={peers} />}
      </div>
    </div>
  );
};

// Render the app
ReactDOM.render(<App />, document.getElementById('app'));


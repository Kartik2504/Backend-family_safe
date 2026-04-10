const jwt = require('jsonwebtoken');
const User = require('../models/User');

const socketHandler = (io) => {
  // Auth middleware for socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication error'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('_id name phone');
      if (!user) return next(new Error('User not found'));

      socket.userId = user._id.toString();
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Socket connected: ${socket.userId}`);

    // Each user joins their personal room
    socket.join(`user:${socket.userId}`);

    // Client sends location update directly via socket (alternative to REST)
    socket.on('location:send', async (data) => {
      try {
        const { lat, lng, accuracy, battery } = data;
        // Broadcast is handled by the REST route; this is a convenience shortcut
        socket.broadcast.to(`user:${socket.userId}`).emit('location:update', {
          userId: socket.userId,
          lat, lng, accuracy, battery,
          timestamp: new Date(),
        });
      } catch (err) {
        socket.emit('error', { message: err.message });
      }
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${socket.userId}`);
    });
  });
};

module.exports = { socketHandler };

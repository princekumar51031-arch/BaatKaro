require("dotenv").config();
const express = require("express");
const http = require("http");
const socketio = require("socket.io");
const sequelize = require("./models/index");
const User = require("./models/user");
const Message = require("./models/message");
const authRoutes = require("./routes/auth");

const app = express();
const server = http.createServer(app);
const io = socketio(server);

app.use(express.json({ limit: "50mb" }));
app.use(express.static(__dirname + "/../public"));
app.use("/api/auth", authRoutes);

sequelize.sync().then(() => console.log("✅ DB synced")).catch(err => console.log(err));

let onlineUsers = {};

io.on("connection", socket => {
  console.log("User connected:", socket.id);

  socket.on("online", ({ userId }) => {
    onlineUsers[userId] = socket.id;
    io.emit("updateOnline", onlineUsers);
  });

  socket.on("join", ({ userId }) => socket.join(userId));

  socket.on("sendMessage", async ({ senderId, receiverId, message, file }) => {
    try {
      const msg = await Message.create({ senderId, receiverId, message, file: file ? JSON.stringify(file) : null });
      io.to(receiverId).emit("receiveMessage", msg);
    } catch (err) {
      console.log("Message Error:", err);
    }
  });

  socket.on("callUser", data => io.to(data.userToCall).emit("callIncoming", { signal: data.signalData, from: data.from }));
  socket.on("answerCall", data => io.to(data.to).emit("callAccepted", data.signal));

  socket.on("disconnect", () => {
    for (let id in onlineUsers) if (onlineUsers[id] === socket.id) delete onlineUsers[id];
    io.emit("updateOnline", onlineUsers);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));

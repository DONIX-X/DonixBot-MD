const moment = require('moment-timezone');
const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

function getBotImagePath() {
  const primary = path.join(__dirname, '../assets/bot_image.jpg');
  const fallback = path.join(__dirname, '../assets/rapid.jpg');

  if (fs.existsSync(primary)) return primary;
  if (fs.existsSync(fallback)) return fallback;
  return null;
}

async function githubCommand(sock, chatId, message) {
  try {
    const profileUrl = 'https://github.com/DONIX-X';
    const res = await fetch('https://api.github.com/users/DONIX-X');
    if (!res.ok) throw new Error('Error fetching GitHub profile data');
    const json = await res.json();

    let txt = `*乂  Donix Bot MD  乂*\n\n`;
    txt += `✩  *GitHub* : ${profileUrl}\n`;
    txt += `✩  *Username* : ${json.login}\n`;
    txt += `✩  *Public Repositories* : ${json.public_repos}\n`;
    txt += `✩  *Followers* : ${json.followers}\n`;
    txt += `✩  *Following* : ${json.following}\n`;
    txt += `✩  *Last Updated* : ${moment().format('DD/MM/YY - HH:mm:ss')}\n\n`;
    txt += `💥 *Donix Bot MD*`;

    const imgPath = getBotImagePath();
    if (!imgPath) {
      await sock.sendMessage(chatId, { text: txt }, { quoted: message });
      return;
    }

    const imgBuffer = fs.readFileSync(imgPath);
    await sock.sendMessage(chatId, { image: imgBuffer, caption: txt }, { quoted: message });
  } catch (error) {
    console.error('GitHub command error:', error);
    await sock.sendMessage(chatId, { text: '❌ Error fetching GitHub profile information.' }, { quoted: message });
  }
}

async function gitcloneCommand(sock, chatId, message) {
  try {
    const text =
      message.message?.conversation ||
      message.message?.extendedTextMessage?.text ||
      '';
    const urlMatch = text.match(/https?:\/\/(?:www\.)?github\.com\/[^/\s]+\/[^/\s]+(?:\.git)?/i);
    if (!urlMatch) {
      await sock.sendMessage(chatId, {
        text: 'Please provide a GitHub repository URL, e.g.\n.gitclone https://github.com/DONIX-X/DonixBot-MD'
      }, { quoted: message });
      return;
    }

    const repoUrl = urlMatch[0].replace(/\.git$/i, '');
    const zipUrl = `${repoUrl}/zipball`;
    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/i);
    const repoName = match ? match[2].replace(/\.git$/i, '') : 'repository';
    const response = await fetch(zipUrl, { method: 'HEAD' });
    if (!response.ok) {
      await sock.sendMessage(chatId, {
        text: 'Failed to fetch repository details. Make sure the URL is correct and the repository is public.'
      }, { quoted: message });
      return;
    }

    await sock.sendMessage(chatId, {
      document: { url: zipUrl },
      mimetype: 'application/zip',
      fileName: `${repoName}.zip`,
      caption: '> *_Downloaded by Donix Bot MD_*'
    }, { quoted: message });
  } catch (error) {
    console.error('Git clone command error:', error);
    await sock.sendMessage(chatId, {
      text: `An error occurred: ${error.message}`
    }, { quoted: message });
  }
}

module.exports = githubCommand;
module.exports.gitcloneCommand = gitcloneCommand;

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Animated,
  Alert,
  Image
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  MobileApi,
  MobileChatMessage,
  MobileMemory,
  MobileTask,
  MobileUserProfile
} from './src/services/api';

type ActiveTab = 'chat' | 'tasks' | 'memory' | 'settings';

function AutoRoadLoader({ label }: { label: string }) {
  const driveAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(driveAnim, { toValue: 1, duration: 950, useNativeDriver: true }),
        Animated.timing(driveAnim, { toValue: 0, duration: 950, useNativeDriver: true })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [driveAnim]);

  const translateX = driveAnim.interpolate({ inputRange: [0, 1], outputRange: [-44, 44] });

  return (
    <View style={styles.autoLoaderWrap}>
      <Animated.View style={[styles.autoCab, { transform: [{ translateX }] }]}>
        <View style={styles.autoCanopy} />
        <View style={styles.autoBody}>
          <View style={styles.autoHeadlamp} />
        </View>
      </Animated.View>
      <View style={styles.autoRoad} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MobileUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'phone'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [phoneChallengeId, setPhoneChallengeId] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState('');

  const [mfaChallengeToken, setMfaChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MobileChatMessage[]>([]);
  const [inputMsg, setInputMsg] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [selectedModel, setSelectedModel] = useState<'lite' | 'pro'>('lite');
  const [personalityMode, setPersonalityMode] = useState<'balanced' | 'developer' | 'professional' | 'academic'>('balanced');
  const [runtimeBadge, setRuntimeBadge] = useState<string>('Checking Engine...');
  const [serverUrlInput, setServerUrlInput] = useState<string>(MobileApi.getServerUrl());
  const [offlineQueue, setOfflineQueue] = useState<string[]>([]);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, 'up' | 'down'>>({});
  const [phoneInput, setPhoneInput] = useState('');
  const [sexInput, setSexInput] = useState<'male' | 'female' | 'other' | 'prefer_not_to_say'>('prefer_not_to_say');
  const [addressInput, setAddressInput] = useState('');

  const [tasks, setTasks] = useState<MobileTask[]>([]);
  const [taskInput, setTaskInput] = useState('');
  const [memories, setMemories] = useState<MobileMemory[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [ragQuery, setRagQuery] = useState('');
  const [ragHits, setRagHits] = useState<Array<{ text: string; score: number; filename: string }>>([]);

  const refreshHealth = async () => {
    try {
      const h = await MobileApi.getHealth();
      setRuntimeBadge(h.aiEngine?.isAlive ? `${h.aiEngine.provider} Live` : 'Fallback Mode');
    } catch {
      setRuntimeBadge('Offline');
    }
  };

  const hydrateSession = async () => {
    try {
      const profile = await MobileApi.getMe();
      setUser(profile);
      setPhoneInput(profile.phone || '');
      setSexInput(profile.sex || 'prefer_not_to_say');
      setAddressInput(profile.address || '');
      if (profile.preferences?.defaultPersonalityMode) {
        const mode = profile.preferences.defaultPersonalityMode;
        if (mode === 'balanced' || mode === 'developer' || mode === 'professional' || mode === 'academic') {
          setPersonalityMode(mode);
        }
      }

      const [convs, loadedTasks, loadedMemories] = await Promise.all([
        MobileApi.getConversations().catch(() => []),
        MobileApi.getTasks().catch(() => []),
        MobileApi.getMemories().catch(() => [])
      ]);

      setTasks(loadedTasks);
      setMemories(loadedMemories);

      if (convs.length > 0) {
        setConversationId(convs[0].id);
        const history = await MobileApi.getMessages(convs[0].id).catch(() => []);
        setMessages(history);
      }
      await refreshHealth();
    } catch {
      await MobileApi.setToken(null);
      setToken(null);
      setUser(null);
    }
  };

  useEffect(() => {
    Promise.all([
      MobileApi.loadConfiguredServerUrl(),
      MobileApi.getOfflineQueue(),
      MobileApi.getToken()
    ])
      .then(async ([url, queued, t]) => {
        setServerUrlInput(url);
        setOfflineQueue(queued);
        await refreshHealth();
        setToken(t);
        if (t) {
          await hydrateSession();
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Validation', 'Email and password are required.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const res = await MobileApi.login(email.trim(), password);
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        return;
      }
      if (res.token) {
        setToken(res.token);
        await hydrateSession();
      }
    } catch (err) {
      Alert.alert('Login Failed', (err as Error).message);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleMfaVerify = async () => {
    if (!mfaChallengeToken || mfaCode.trim().length < 6) {
      Alert.alert('MFA Code', 'Enter your 6-digit authenticator or recovery code.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const res = await MobileApi.verifyMfaChallenge(mfaChallengeToken, mfaCode.trim());
      setMfaChallengeToken(null);
      setMfaCode('');
      setToken(res.token);
      setUser(res.user);
      await hydrateSession();
    } catch (err) {
      Alert.alert('MFA Verification Failed', (err as Error).message);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSignup = async () => {
    if (!email.trim() || !password || !name.trim() || !username.trim()) {
      Alert.alert('Validation', 'Please fill out all fields.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const res = await MobileApi.signup(email.trim(), password, name.trim(), username.trim());
      setToken(res.token);
      setUser(res.user);
      await hydrateSession();
    } catch (err) {
      Alert.alert('Signup Failed', (err as Error).message);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSendMobileOtp = async () => {
    if (!authPhone.trim()) {
      Alert.alert('Validation', 'Enter phone number with country code (e.g. +919876543210).');
      return;
    }
    setSubmittingAuth(true);
    try {
      const sent = await MobileApi.sendPhoneOtp(authPhone.trim());
      setPhoneChallengeId(sent.challengeId);
      setPhoneOtpCode('');
      Alert.alert('OTP Sent', `6-digit verification code sent to ${sent.maskedPhone}.`);
    } catch (err) {
      Alert.alert('OTP Failed', (err as Error).message);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleVerifyMobileOtp = async () => {
    if (!phoneChallengeId || !/^\d{6}$/.test(phoneOtpCode.trim())) {
      Alert.alert('OTP Code', 'Enter the 6-digit verification code.');
      return;
    }
    setSubmittingAuth(true);
    try {
      const res = await MobileApi.verifyPhoneOtp({
        challengeId: phoneChallengeId,
        phone: authPhone.trim(),
        code: phoneOtpCode.trim(),
        ...(name.trim().length >= 2 ? { name: name.trim() } : {})
      });
      if (res.mfaRequired && res.mfaChallengeToken) {
        setMfaChallengeToken(res.mfaChallengeToken);
        return;
      }
      if (res.token) {
        setPhoneChallengeId(null);
        setPhoneOtpCode('');
        setToken(res.token);
        await hydrateSession();
      }
    } catch (err) {
      Alert.alert('Verification Failed', (err as Error).message);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    await MobileApi.logout(false);
    setToken(null);
    setUser(null);
    setConversationId(null);
    setMessages([]);
    setTasks([]);
    setMemories([]);
  };

  const sendPromptText = async (trimmed: string) => {
    const tempUserId = `user-${Date.now()}`;
    const tempAssistantId = `assistant-${Date.now() + 1}`;

    setSendingChat(true);
    setMessages(prev => [...prev, { id: tempUserId, role: 'user', content: trimmed }]);

    try {
      let convId = conversationId;
      if (!convId) {
        const created = await MobileApi.createConversation(
          trimmed.slice(0, 40),
          personalityMode,
          selectedModel
        );
        convId = created.id;
        setConversationId(convId);
      }

      const reply = await MobileApi.sendChatStream(
        convId,
        trimmed,
        personalityMode,
        selectedModel,
        partial => {
          setMessages(prev => {
            const exists = prev.some(m => m.id === tempAssistantId);
            if (exists) {
              return prev.map(m => (m.id === tempAssistantId ? { ...m, content: partial } : m));
            }
            return [...prev, { id: tempAssistantId, role: 'assistant', content: partial }];
          });
        }
      );

      const synced = await MobileApi.getMessages(convId).catch(() => null);
      if (synced && synced.length > 0) {
        setMessages(synced);
      } else {
        setMessages(prev => {
          const exists = prev.some(m => m.id === tempAssistantId);
          if (exists) {
            return prev.map(m => (m.id === tempAssistantId ? { ...m, content: reply } : m));
          }
          return [...prev, { id: tempAssistantId, role: 'assistant', content: reply }];
        });
      }
      return true;
    } catch (err) {
      const queued = await MobileApi.enqueueOfflinePrompt(trimmed);
      setOfflineQueue(queued);
      Alert.alert(
        'Saved to Offline Queue',
        `Could not reach BANTAI server (${(err as Error).message || 'network error'}). Saved message to offline queue.`
      );
      return false;
    } finally {
      setSendingChat(false);
    }
  };

  const handleSendMessage = async () => {
    const trimmed = inputMsg.trim();
    if (!trimmed || sendingChat) return;
    setInputMsg('');
    await sendPromptText(trimmed);
  };

  const handleFlushOfflineQueue = async () => {
    if (offlineQueue.length === 0 || sendingChat) return;
    const [first, ...rest] = offlineQueue;
    const ok = await sendPromptText(first);
    if (ok) {
      await MobileApi.setOfflineQueue(rest);
      setOfflineQueue(rest);
    }
  };

  const handleSaveServerUrl = async () => {
    try {
      const normalized = await MobileApi.setServerUrl(serverUrlInput);
      setServerUrlInput(normalized);
      await refreshHealth();
      Alert.alert('Workstation URL Updated', `Paired to ${normalized}`);
    } catch (err) {
      Alert.alert('Invalid URL', (err as Error).message);
    }
  };

  const handleMobileFeedback = async (msgId: string, rating: 'up' | 'down') => {
    if (msgId.startsWith('assistant-') || msgId.startsWith('user-')) return;
    try {
      await MobileApi.sendFeedback(msgId, rating);
      setFeedbackGiven(prev => ({ ...prev, [msgId]: rating }));
    } catch (err) {
      Alert.alert('Feedback Error', (err as Error).message);
    }
  };

  const handleUploadKnowledgeNote = async () => {
    const cleanTitle = (noteTitle.trim() || `mobile_note_${Date.now()}.txt`).replace(/[^a-zA-Z0-9._ -]/g, '_');
    const finalName = cleanTitle.endsWith('.txt') || cleanTitle.endsWith('.md') ? cleanTitle : `${cleanTitle}.txt`;
    if (!noteBody.trim()) {
      Alert.alert('Validation', 'Enter note text to index into your Knowledge Base.');
      return;
    }
    try {
      const res = await MobileApi.uploadKnowledgeNote(finalName, noteBody.trim());
      setNoteTitle('');
      setNoteBody('');
      Alert.alert('Indexed', `Saved "${finalName}" (${res.chunkCount} searchable chunks).`);
    } catch (err) {
      Alert.alert('Upload Failed', (err as Error).message);
    }
  };

  const handleRagSearch = async () => {
    if (!ragQuery.trim()) return;
    try {
      const hits = await MobileApi.queryKnowledge(ragQuery.trim(), 3);
      setRagHits(hits);
    } catch (err) {
      Alert.alert('Search Failed', (err as Error).message);
    }
  };

  const handleAddTask = async () => {
    const title = taskInput.trim();
    if (!title) return;
    setTaskInput('');
    try {
      const created = await MobileApi.createTask(title);
      setTasks(prev => [created, ...prev]);
    } catch (err) {
      Alert.alert('Task Error', (err as Error).message);
    }
  };

  const handleToggleTask = async (task: MobileTask) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    try {
      const updated = await MobileApi.updateTaskStatus(task.id, nextStatus);
      setTasks(prev => prev.map(t => (t.id === task.id ? updated : t)));
    } catch (err) {
      Alert.alert('Task Error', (err as Error).message);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await MobileApi.deleteTask(taskId);
      setTasks(prev => prev.filter(t => t.id !== taskId));
    } catch (err) {
      Alert.alert('Task Error', (err as Error).message);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <StatusBar style="light" />
        <AutoRoadLoader label="Starting BANTAI Mobile..." />
      </SafeAreaView>
    );
  }

  if (!token) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <StatusBar style="light" />
        <View style={styles.card}>
          <View style={styles.brandLogoWrap}>
            <Image
              source={require('./assets/logo.png')}
              style={styles.brandLogoImg}
              resizeMode="contain"
              accessibilityLabel="BANTAI brand logo"
            />
          </View>
          <Text style={styles.logoTitle}>BANTAI AI</Text>
          <Text style={styles.logoSubtitle}>Apna Model. Apna Dimaag.</Text>

          {mfaChallengeToken ? (
            <>
              <Text style={styles.infoBanner}>
                Enter the 6-digit code from your authenticator app or a recovery code.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="123456 or XXXX-XXXX"
                placeholderTextColor="#64748b"
                value={mfaCode}
                onChangeText={setMfaCode}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                style={styles.primaryBtn}
                disabled={submittingAuth}
                onPress={handleMfaVerify}
              >
                <Text style={styles.primaryBtnText}>
                  {submittingAuth ? 'Verifying...' : 'Verify MFA Code'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMfaChallengeToken(null);
                  setMfaCode('');
                }}
              >
                <Text style={styles.switchText}>Back to login</Text>
              </TouchableOpacity>
            </>
          ) : authMode === 'phone' ? (
            <>
              <TextInput
                style={styles.input}
                placeholder="Phone (+91 9876543210)"
                placeholderTextColor="#64748b"
                value={authPhone}
                editable={!phoneChallengeId}
                onChangeText={setAuthPhone}
                keyboardType="phone-pad"
              />
              {!phoneChallengeId ? (
                <TextInput
                  style={styles.input}
                  placeholder="Full Name (optional for new users)"
                  placeholderTextColor="#64748b"
                  value={name}
                  onChangeText={setName}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  placeholder="6-digit OTP code"
                  placeholderTextColor="#64748b"
                  value={phoneOtpCode}
                  onChangeText={t => setPhoneOtpCode(t.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              )}

              <TouchableOpacity
                style={styles.primaryBtn}
                disabled={submittingAuth}
                onPress={phoneChallengeId ? handleVerifyMobileOtp : handleSendMobileOtp}
              >
                <Text style={styles.primaryBtnText}>
                  {submittingAuth ? 'Please wait...' : phoneChallengeId ? 'Verify OTP & Sign In' : 'Send OTP'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setAuthMode('login');
                  setPhoneChallengeId(null);
                  setPhoneOtpCode('');
                }}
              >
                <Text style={styles.switchText}>Back to Email Sign In</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {authMode === 'signup' && (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor="#64748b"
                    value={name}
                    onChangeText={setName}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Username"
                    placeholderTextColor="#64748b"
                    value={username}
                    onChangeText={setUsername}
                    autoCapitalize="none"
                  />
                </>
              )}
              <TextInput
                style={styles.input}
                placeholder="Email address"
                placeholderTextColor="#64748b"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <TextInput
                style={styles.input}
                placeholder="Password"
                placeholderTextColor="#64748b"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />

              <TouchableOpacity
                style={styles.primaryBtn}
                disabled={submittingAuth}
                onPress={authMode === 'login' ? handleLogin : handleSignup}
              >
                <Text style={styles.primaryBtnText}>
                  {submittingAuth ? 'Authenticating...' : authMode === 'login' ? 'Sign In' : 'Create Account'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => setAuthMode(m => (m === 'login' ? 'signup' : 'login'))}>
                <Text style={styles.switchText}>
                  {authMode === 'login' ? "Don't have an account? Sign Up" : 'Already registered? Sign In'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setAuthMode('phone');
                  setPhoneChallengeId(null);
                  setPhoneOtpCode('');
                }}
              >
                <Text style={[styles.switchText, { marginTop: 8, color: '#ffd166' }]}>
                  Sign In with Phone OTP
                </Text>
              </TouchableOpacity>

              <View style={{ marginTop: 18, borderTopWidth: 1, borderTopColor: '#1e293b', paddingTop: 12 }}>
                <Text style={styles.headerSub}>Home Workstation API URL ({runtimeBadge}):</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginBottom: 0, paddingVertical: 8 }]}
                    placeholder="http://192.168.1.x:4000/api"
                    placeholderTextColor="#64748b"
                    value={serverUrlInput}
                    onChangeText={setServerUrlInput}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity style={styles.sendBtn} onPress={handleSaveServerUrl}>
                    <Text style={styles.sendText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const handleSaveMobileProfile = async () => {
    try {
      const updated = await MobileApi.updateProfile({
        phone: phoneInput.trim(),
        sex: sexInput,
        address: addressInput.trim()
      });
      setUser(updated);
      Alert.alert('Saved', 'Profile saved & encrypted in MongoDB.');
    } catch (err) {
      Alert.alert('Profile Error', (err as Error).message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerBrandRow}>
          <Image
            source={require('./assets/logo-mark.png')}
            style={styles.headerLogoMark}
            resizeMode="contain"
            accessibilityLabel="BANTAI brand logo"
          />
          <View>
            <Text style={styles.headerTitle}>BANTAI</Text>
            <Text style={styles.headerSub}>
              {selectedModel.toUpperCase()} · {personalityMode} · {runtimeBadge}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      {/* Main Content */}
      <View style={styles.body}>
        {activeTab === 'chat' && (
          <View style={styles.flexOne}>
            {offlineQueue.length > 0 && (
              <TouchableOpacity
                onPress={handleFlushOfflineQueue}
                style={{ backgroundColor: '#f59e0b22', padding: 10, borderBottomWidth: 1, borderBottomColor: '#f59e0b55' }}
              >
                <Text style={{ color: '#fbbf24', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
                  {offlineQueue.length} queued offline prompt(s) — Tap to send now
                </Text>
              </TouchableOpacity>
            )}
            <ScrollView style={styles.messagesList} contentContainerStyle={{ paddingBottom: 16 }}>
              {messages.length === 0 ? (
                <Text style={styles.emptyText}>
                  Welcome! Messages stream directly from your private BANTAI backend (supports English &amp; natural Hinglish).
                </Text>
              ) : (
                messages.map(m => (
                  <View
                    key={m.id}
                    style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.botBubble]}
                  >
                    <Text style={styles.bubbleText}>{m.content}</Text>
                    {m.role === 'assistant' && !m.id.startsWith('assistant-') && (
                      <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
                        <TouchableOpacity onPress={() => handleMobileFeedback(m.id, 'up')}>
                          <Text style={{ fontSize: 11, color: feedbackGiven[m.id] === 'up' ? '#10b981' : '#94a3b8' }}>
                            Helpful
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleMobileFeedback(m.id, 'down')}>
                          <Text style={{ fontSize: 11, color: feedbackGiven[m.id] === 'down' ? '#f87171' : '#94a3b8' }}>
                            Needs Fix
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))
              )}
              {sendingChat && <AutoRoadLoader label="Cruising reply..." />}
            </ScrollView>

            <View style={styles.composer}>
              <TextInput
                style={styles.composerInput}
                placeholder="Ask BANTAI anything..."
                placeholderTextColor="#64748b"
                value={inputMsg}
                onChangeText={setInputMsg}
              />
              <TouchableOpacity
                style={[styles.sendBtn, sendingChat && { opacity: 0.5 }]}
                disabled={sendingChat}
                onPress={handleSendMessage}
              >
                <Text style={styles.sendText}>{sendingChat ? '...' : 'Send'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeTab === 'tasks' && (
          <View style={styles.flexOne}>
            <View style={styles.composer}>
              <TextInput
                style={styles.composerInput}
                placeholder="New task title..."
                placeholderTextColor="#64748b"
                value={taskInput}
                onChangeText={setTaskInput}
              />
              <TouchableOpacity style={styles.sendBtn} onPress={handleAddTask}>
                <Text style={styles.sendText}>Add</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.messagesList}>
              {tasks.length === 0 ? (
                <Text style={styles.emptyText}>No tasks yet. Create one above.</Text>
              ) : (
                tasks.map(t => (
                  <View key={t.id} style={styles.taskCard}>
                    <TouchableOpacity style={styles.flexOne} onPress={() => handleToggleTask(t)}>
                      <Text
                        style={[
                          styles.taskTitle,
                          t.status === 'completed' && { textDecorationLine: 'line-through', color: '#64748b' }
                        ]}
                      >
                        {t.status === 'completed' ? '[Done] ' : '[ ] '}
                        {t.title}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteTask(t.id)}>
                      <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
              {sendingChat && <AutoRoadLoader label="Cruising reply..." />}
            </ScrollView>
          </View>
        )}

        {activeTab === 'memory' && (
          <ScrollView style={styles.messagesList}>
            <View style={[styles.taskCard, { flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
              <Text style={styles.memCategory}>ADD NOTE TO PRIVATE RAG KNOWLEDGE BASE</Text>
              <TextInput
                style={[styles.input, { marginBottom: 4 }]}
                placeholder="Note filename (e.g. rent_notes.txt)"
                placeholderTextColor="#64748b"
                value={noteTitle}
                onChangeText={setNoteTitle}
              />
              <TextInput
                style={[styles.input, { marginBottom: 4, minHeight: 60 }]}
                placeholder="Write bilingual Hindi/English note content..."
                placeholderTextColor="#64748b"
                value={noteBody}
                onChangeText={setNoteBody}
                multiline
              />
              <TouchableOpacity style={styles.primaryBtn} onPress={handleUploadKnowledgeNote}>
                <Text style={styles.primaryBtnText}>Index Note into RAG</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.composer}>
              <TextInput
                style={styles.composerInput}
                placeholder="Search knowledge (English or Hinglish)..."
                placeholderTextColor="#64748b"
                value={ragQuery}
                onChangeText={setRagQuery}
              />
              <TouchableOpacity style={styles.sendBtn} onPress={handleRagSearch}>
                <Text style={styles.sendText}>Search</Text>
              </TouchableOpacity>
            </View>

            {ragHits.map((h, i) => (
              <View key={`${h.filename}-${i}`} style={styles.taskCard}>
                <View style={styles.flexOne}>
                  <Text style={styles.memCategory}>{h.filename} · SCORE {h.score}</Text>
                  <Text style={styles.taskTitle}>{h.text}</Text>
                </View>
              </View>
            ))}

            {memories.length === 0 ? (
              <Text style={styles.emptyText}>No persistent memories stored yet.</Text>
            ) : (
              memories.map(mem => (
                <View key={mem.id} style={styles.taskCard}>
                  <View style={styles.flexOne}>
                    <Text style={styles.memCategory}>{mem.category.toUpperCase()}</Text>
                    <Text style={styles.taskTitle}>{mem.content}</Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        )}

        {activeTab === 'settings' && (
          <ScrollView style={styles.settingsBox}>
            <Text style={styles.taskTitle}>Account: {user?.email}</Text>
            <Text style={styles.headerSub}>Username: @{user?.username} · UID: {user?.userId}</Text>
            <Text style={styles.headerSub}>
              MFA Status: {user?.mfaEnabled ? 'Enabled (Protected)' : 'Disabled'}
            </Text>

            <Text style={[styles.memCategory, { marginTop: 16 }]}>ENCRYPTED PERSONAL INFO (MONGODB)</Text>
            <TextInput
              style={styles.input}
              placeholder="Phone (+91...)"
              placeholderTextColor="#6c7388"
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
            />
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }}>
              {(['male', 'female', 'other'] as const).map(s => (
                <TouchableOpacity
                  key={s}
                  onPress={() => setSexInput(s)}
                  style={[
                    styles.sendBtn,
                    { flex: 1, paddingVertical: 8, backgroundColor: sexInput === s ? '#f0b232' : '#171925' }
                  ]}
                >
                  <Text style={[styles.sendText, { color: sexInput === s ? '#0a0a0f' : '#f4f1ea' }]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.input}
              placeholder="Address"
              placeholderTextColor="#6c7388"
              value={addressInput}
              onChangeText={setAddressInput}
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveMobileProfile}>
              <Text style={styles.primaryBtnText}>Save Personal Profile</Text>
            </TouchableOpacity>

            <Text style={[styles.memCategory, { marginTop: 16 }]}>INFERENCE MODEL</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['lite', 'pro'] as const).map(mod => (
                <TouchableOpacity
                  key={mod}
                  onPress={() => setSelectedModel(mod)}
                  style={[
                    styles.sendBtn,
                    { flex: 1, paddingVertical: 10, backgroundColor: selectedModel === mod ? '#f0b232' : '#171925' }
                  ]}
                >
                  <Text style={[styles.sendText, { color: selectedModel === mod ? '#0a0a0f' : '#f4f1ea' }]}>
                    {mod === 'lite' ? 'Lite (3B)' : 'Pro (7B)'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.memCategory, { marginTop: 16 }]}>PERSONALITY MODE</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(['balanced', 'developer', 'professional', 'academic'] as const).map(mode => (
                <TouchableOpacity
                  key={mode}
                  onPress={() => setPersonalityMode(mode)}
                  style={[
                    styles.sendBtn,
                    { paddingVertical: 8, backgroundColor: personalityMode === mode ? '#f0b232' : '#171925' }
                  ]}
                >
                  <Text style={[styles.sendText, { color: personalityMode === mode ? '#0a0a0f' : '#f4f1ea' }]}>{mode}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.memCategory, { marginTop: 16 }]}>HOME WORKSTATION URL ({runtimeBadge})</Text>
            <TextInput
              style={styles.input}
              placeholder="http://192.168.1.x:4000/api"
              placeholderTextColor="#64748b"
              value={serverUrlInput}
              onChangeText={setServerUrlInput}
              autoCapitalize="none"
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveServerUrl}>
              <Text style={styles.primaryBtnText}>Pair Workstation Endpoint</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </View>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {(['chat', 'tasks', 'memory', 'settings'] as ActiveTab[]).map(tab => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabItem, activeTab === tab && styles.tabItemActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabLabel, activeTab === tab && styles.tabLabelActive]}>
              {tab.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  container: { flex: 1, backgroundColor: '#0a0a0f' },
  center: { flex: 1, backgroundColor: '#0a0a0f', alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#a3a8b8', marginTop: 10, fontSize: 12 },
  autoLoaderWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 14 },
  autoCab: { alignItems: 'center' },
  autoCanopy: { width: 22, height: 8, backgroundColor: '#181a24', borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1, borderColor: '#f4f1ea55' },
  autoBody: { width: 34, height: 11, backgroundColor: '#f0b232', borderRadius: 4, justifyContent: 'center', alignItems: 'flex-end', paddingRight: 2 },
  autoHeadlamp: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#ffd166' },
  autoRoad: { width: 140, height: 2, backgroundColor: '#f0b23255', marginTop: 3, borderRadius: 1 },
  authContainer: { flex: 1, backgroundColor: '#0a0a0f', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: '#11121a', borderRadius: 16, padding: 24, borderWidth: 1, borderColor: '#f4f1ea18' },
  brandLogoWrap: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#f0b232',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },
  brandLogoImg: { width: '100%', height: '100%' },
  logoTitle: { color: '#f4f1ea', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  logoSubtitle: { color: '#f0b232', fontSize: 12, textAlign: 'center', marginBottom: 20 },
  infoBanner: { color: '#ebe7de', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  input: {
    backgroundColor: '#0a0a0f',
    color: '#f4f1ea',
    borderWidth: 1,
    borderColor: '#f4f1ea22',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    fontSize: 14
  },
  primaryBtn: { backgroundColor: '#f0b232', padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  primaryBtnText: { color: '#0a0a0f', fontWeight: '700', fontSize: 14 },
  switchText: { color: '#f0b232', textAlign: 'center', marginTop: 16, fontSize: 13 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b'
  },
  headerBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogoMark: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#f0b232'
  },
  headerTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  logoutBtn: { backgroundColor: '#1e1b4b', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  logoutText: { color: '#c7d2fe', fontSize: 12, fontWeight: '600' },
  body: { flex: 1 },
  messagesList: { flex: 1, padding: 14 },
  emptyText: { color: '#64748b', textAlign: 'center', marginTop: 40, fontSize: 13 },
  bubble: { padding: 12, borderRadius: 14, marginBottom: 10, maxWidth: '85%' },
  userBubble: { backgroundColor: '#171925', borderWidth: 1, borderColor: '#f0b23255', alignSelf: 'flex-end' },
  botBubble: { backgroundColor: '#11121a', borderWidth: 1, borderColor: '#f4f1ea14', alignSelf: 'flex-start' },
  bubbleText: { color: '#f4f1ea', fontSize: 14, lineHeight: 20 },
  composer: {
    flexDirection: 'row',
    padding: 10,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: '#f4f1ea14',
    backgroundColor: '#0d0e15'
  },
  composerInput: {
    flex: 1,
    backgroundColor: '#0a0a0f',
    color: '#f4f1ea',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#f4f1ea22'
  },
  sendBtn: { backgroundColor: '#f0b232', borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  sendText: { color: '#0a0a0f', fontWeight: '700', fontSize: 13 },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0f0f1a',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b'
  },
  taskTitle: { color: '#f8fafc', fontSize: 14 },
  deleteText: { color: '#f87171', fontSize: 12, fontWeight: '600', marginLeft: 12 },
  memCategory: { color: '#f0b232', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  settingsBox: { padding: 20, gap: 8 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#f4f1ea14',
    backgroundColor: '#0d0e15'
  },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabItemActive: { borderTopWidth: 2, borderTopColor: '#f0b232' },
  tabLabel: { color: '#6c7388', fontSize: 11, fontWeight: '700' },
  tabLabelActive: { color: '#f0b232' }
});

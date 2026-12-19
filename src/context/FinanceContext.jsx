import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { FinanceContext, useFinance } from './financeContextCore';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { runOptimisticMutation } from '../utils/optimisticSync';
import { db, doc, onSnapshot, setDoc, writeBatch } from '../firebase';
import {
  calculateTotalIncome,
  calculateTotalExpenses,
  calculateCategorySpending,
  getLocalDateString,
  MAX_TRANSACTION_AMOUNT
} from '../services/transactionService';
import {
  calculateTotalAccountBalance,
  ensureKampusKashAccount,
  removeKampusKashAccount,
  KAMPUSKASH_ACCOUNT_ID,
  KAMPUSKASH_ACCOUNT_TYPE
} from '../services/accountService';
import { getUserWallet } from '../services/walletService';
import {
  setTutorialCompletion,
  setOnboardingStatus,
  ONBOARDING_KEY_PREFIX,
  ONBOARDING_STEP_PREFIX
} from '../services/settingsService';

export { FinanceContext, useFinance };

const STORAGE_KEYS = {
  TRANSACTIONS: 'student_tracker_transactions',
  CATEGORIES: 'student_tracker_categories',
  BUDGETS: 'student_tracker_budgets',
  SAVINGS: 'student_tracker_savings',
  ACCOUNTS: 'student_tracker_accounts',
  TUTORIAL: 'kampuskash_tutorial_completed'
};

const WALLET_TRANSFER_CATEGORY = {
  id: 'cat-wallet-transfer',
  name: 'Transfer',
  type: 'expense',
  color: '#0EA5E9',
  icon: 'Wallet',
  isSystem: true
};

const SAVINGS_CATEGORY = {
  id: 'cat-savings',
  name: 'Savings',
  type: 'expense',
  color: '#06B6D4',
  icon: 'PiggyBank',
  isSystem: true
};

const OTHER_EXPENSE_CATEGORY = {
  id: 'cat-other',
  name: 'Other',
  type: 'expense',
  color: '#71717A',
  icon: 'Tag'
};

const SYSTEM_CATEGORY_IDS = new Set(['cat-wallet-transfer', 'cat-savings']);

function sanitizeCsvCell(val) {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function stripDangerousKeys(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = v;
  }
  return clean;
}

const defaultCategories = [
  { id: 'cat-1', name: 'Allowance', type: 'income', color: '#10B981', icon: 'Wallet' },
  { id: 'cat-2', name: 'Scholarship / Loan', type: 'income', color: '#059669', icon: 'Award' },
  { id: 'cat-3', name: 'Part-time Job', type: 'income', color: '#3B82F6', icon: 'Briefcase' },
  { id: 'cat-4', name: 'Tuition & Fees', type: 'expense', color: '#EF4444', icon: 'GraduationCap' },
  { id: 'cat-5', name: 'Hostel & Rent', type: 'expense', color: '#F59E0B', icon: 'Home' },
  { id: 'cat-6', name: 'Food & Dining', type: 'expense', color: '#8B5CF6', icon: 'Utensils' },
  { id: 'cat-7', name: 'Books & Supplies', type: 'expense', color: '#EC4899', icon: 'BookOpen' },
  { id: 'cat-8', name: 'Transport & Commute', type: 'expense', color: '#14B8A6', icon: 'Bus' },
  { id: 'cat-9', name: 'Entertainment & Leisure', type: 'expense', color: '#6366F1', icon: 'Film' },
  OTHER_EXPENSE_CATEGORY,
  WALLET_TRANSFER_CATEGORY,
  SAVINGS_CATEGORY
];

function ensureWalletTransferCategory(catList = []) {
  const list = Array.isArray(catList) && catList.length > 0 ? [...catList] : [...defaultCategories];
  const existingIdx = list.findIndex(
    (c) => c.id === 'cat-wallet-transfer' || c.name?.toLowerCase() === 'wallet transfer' || c.name?.toLowerCase() === 'transfer'
  );
  if (existingIdx === -1) {
    list.push(WALLET_TRANSFER_CATEGORY);
  } else {
    list[existingIdx] = { ...list[existingIdx], id: 'cat-wallet-transfer', name: 'Transfer', isSystem: true };
  }
  if (!list.some((c) => c.id === 'cat-savings')) {
    list.push(SAVINGS_CATEGORY);
  }
  if (!list.some((c) => c.id === 'cat-other' || /^(?:other|others|general\s*&?\s*others?)$/i.test(String(c.name || '').trim()))) {
    list.push(OTHER_EXPENSE_CATEGORY);
  }
  return list;
}

/**
 * Demo and pitch users get the built-in KampusKash demo account in their account list.
 * Real users only have the accounts they add themselves (any stored KampusKash entry is dropped).
 */
function resolveAccounts(list, uid, isDemoUser) {
  if (!isDemoUser) return removeKampusKashAccount(list);
  const walletBal = uid ? getUserWallet(uid)?.balance ?? null : null;
  return ensureKampusKashAccount(list, walletBal);
}

export function FinanceProvider({ children }) {
  const { user, updateUserProfile } = useAuth();
  const { showError } = useToast();
  const userId = user?.id;
  const isDemoUser = Boolean(user?.isDemoUser);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // State
  const [categories, setCategories] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.CATEGORIES}_${userId}`);
      return ensureWalletTransferCategory(saved ? JSON.parse(saved) : defaultCategories);
    } catch { return defaultCategories; }
  });

  const [transactions, setTransactions] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [budgets, setBudgets] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.BUDGETS}_${userId}`);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [savingsGoals, setSavingsGoals] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.SAVINGS}_${userId}`);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [accounts, setAccounts] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`);
      const parsed = saved ? JSON.parse(saved) : [];
      return resolveAccounts(parsed, userId, isDemoUser);
    } catch {
      return resolveAccounts([], null, isDemoUser);
    }
  });

  const [tutorialCompleted, setTutorialCompleted] = useState(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEYS.TUTORIAL}_${userId}`);
      return saved === 'true';
    } catch { return false; }
  });

  const [onboardingCompleted, setOnboardingCompleted] = useState(() => {
    try {
      const saved = localStorage.getItem(`${ONBOARDING_KEY_PREFIX}${userId}`);
      if (saved !== null) return saved === 'true';
      const tut = localStorage.getItem(`${STORAGE_KEYS.TUTORIAL}_${userId}`);
      return tut === 'true';
    } catch { return false; }
  });

  const [onboardingStep, setOnboardingStep] = useState(() => {
    try {
      const step = localStorage.getItem(`${ONBOARDING_STEP_PREFIX}${userId}`);
      if (step) return step;
      const saved = localStorage.getItem(`${ONBOARDING_KEY_PREFIX}${userId}`);
      if (saved === 'true') return 'completed';
    } catch {}
    return 'profile';
  });

  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const reloadFinanceFromStorage = useCallback((targetUid = userId) => {
    if (!targetUid) return;
    try {
      const savedCat = localStorage.getItem(`${STORAGE_KEYS.CATEGORIES}_${targetUid}`);
      setCategories(ensureWalletTransferCategory(savedCat ? JSON.parse(savedCat) : defaultCategories));

      const savedTx = localStorage.getItem(`${STORAGE_KEYS.TRANSACTIONS}_${targetUid}`);
      setTransactions(savedTx ? JSON.parse(savedTx) : []);

      const savedBud = localStorage.getItem(`${STORAGE_KEYS.BUDGETS}_${targetUid}`);
      setBudgets(savedBud ? JSON.parse(savedBud) : []);

      const savedSav = localStorage.getItem(`${STORAGE_KEYS.SAVINGS}_${targetUid}`);
      setSavingsGoals(savedSav ? JSON.parse(savedSav) : []);

      const savedAcc = localStorage.getItem(`${STORAGE_KEYS.ACCOUNTS}_${targetUid}`);
      setAccounts(resolveAccounts(savedAcc ? JSON.parse(savedAcc) : [], targetUid, isDemoUser));

      const savedTut = localStorage.getItem(`${STORAGE_KEYS.TUTORIAL}_${targetUid}`);
      const savedOnb = localStorage.getItem(`${ONBOARDING_KEY_PREFIX}${targetUid}`);
      const savedStep = localStorage.getItem(`${ONBOARDING_STEP_PREFIX}${targetUid}`);
      const isPitchUser = Boolean(userRef.current?.isPitchDemo);

      setTutorialCompleted(isPitchUser || savedTut === 'true' || savedOnb === 'true');
      setOnboardingCompleted(isPitchUser || savedOnb === 'true' || savedTut === 'true');
      setOnboardingStep(isPitchUser ? 'completed' : (savedStep || (savedOnb === 'true' ? 'completed' : 'profile')));
    } catch {
      // ignore storage errors
    }
  }, [userId, isDemoUser]);

  // Reload local user finance data whenever userId changes (e.g. Pitch Mode account switching)
  useEffect(() => {
    if (userId) {
      reloadFinanceFromStorage(userId);
    }
  }, [userId, reloadFinanceFromStorage]);

  // Real-time Firestore Sync per User UID
  useEffect(() => {
    if (!userId || user?.isDemoUser) {
      setIsLoading(false);
      return;
    }
    if (!db) {
      setIsLoading(false);
      return;
    }
    const userDocRef = doc(db, 'users', userId);
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      const currentUser = userRef.current;
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.profile && updateUserProfile && currentUser) {
          const p = data.profile;
          if (
            currentUser.username !== p.username ||
            currentUser.university !== p.university ||
            currentUser.bio !== p.bio ||
            currentUser.monthlyBudget !== p.monthlyBudget ||
            currentUser.currency !== p.currency ||
            currentUser.avatar !== p.avatar
          ) {
            updateUserProfile(p);
          }
        }
        if (data.categories) setCategories(ensureWalletTransferCategory(data.categories));
        if (data.transactions) setTransactions(data.transactions);
        if (data.budgets) setBudgets(data.budgets);
        if (data.savingsGoals) setSavingsGoals(data.savingsGoals);
        if (Array.isArray(data.accounts)) {
          // This listener only runs for real (non-demo) users
          setAccounts(removeKampusKashAccount(data.accounts));
        }

        // Synchronize onboarding & tutorial status
        if (typeof data.onboardingCompleted === 'boolean') {
          setOnboardingCompleted(data.onboardingCompleted);
          const resolvedStep = data.onboardingStep || (data.onboardingCompleted ? 'completed' : 'profile');
          setOnboardingStep(resolvedStep);
          setTutorialCompleted(data.onboardingCompleted || Boolean(data.tutorialCompleted));
          try {
            localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${userId}`, String(data.onboardingCompleted));
            localStorage.setItem(`${ONBOARDING_STEP_PREFIX}${userId}`, resolvedStep);
            localStorage.setItem(`${STORAGE_KEYS.TUTORIAL}_${userId}`, String(data.onboardingCompleted || Boolean(data.tutorialCompleted)));
          } catch (e) {
            console.error('LocalStorage write error', e);
          }
        } else {
          const isProfileSet = Boolean(
            data.profile?.username &&
            data.profile.username !== 'Student' &&
            !/^[a-f0-9]{20,}$/i.test(data.profile.username.replace(/[\s-]/g, '')) &&
            (data.profile.university || data.profile.bio || data.profile.monthlyBudget)
          );
          const hasFinancialHistory = Boolean(
            (data.transactions && data.transactions.length > 0) ||
            (data.accounts && data.accounts.length > 0) ||
            data.tutorialCompleted === true
          );

          if (isProfileSet || hasFinancialHistory) {
            setOnboardingCompleted(true);
            setOnboardingStep('completed');
            setTutorialCompleted(true);
            try {
              localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${userId}`, 'true');
              localStorage.setItem(`${ONBOARDING_STEP_PREFIX}${userId}`, 'completed');
              localStorage.setItem(`${STORAGE_KEYS.TUTORIAL}_${userId}`, 'true');
            } catch (_e) {}
            setDoc(userDocRef, {
              onboardingCompleted: true,
              onboardingStep: 'completed',
              tutorialCompleted: true
            }, { merge: true }).catch(() => {});
          } else {
            setOnboardingCompleted(false);
            setOnboardingStep('profile');
            try {
              localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${userId}`, 'false');
              localStorage.setItem(`${ONBOARDING_STEP_PREFIX}${userId}`, 'profile');
            } catch (_e) {}
          }
        }
      } else if (currentUser) {
        setDoc(userDocRef, {
          profile: {
            username: currentUser.username,
            email: currentUser.email,
            university: currentUser.university,
            currency: currentUser.currency || 'RM'
          },
          categories: defaultCategories,
          transactions: [],
          budgets: [],
          savingsGoals: [],
          accounts: [],
          onboardingCompleted: false,
          onboardingStep: 'profile',
          tutorialCompleted: false,
          createdAt: new Date().toISOString()
        }, { merge: true }).catch(err => console.warn('Firestore seed warning', err));
      }
      setIsLoading(false);
      setLoadError(null);
    }, (err) => {
      console.warn('Firestore sync listener error', err);
      setIsLoading(false);
      setLoadError('Unable to sync with cloud. Your data may not be saved.');
    });

    return () => unsubscribe();
  }, [userId, updateUserProfile]);

  const updateOnboardingStep = useCallback((step) => {
    setOnboardingStep(step);
    try {
      localStorage.setItem(`${ONBOARDING_STEP_PREFIX}${userId}`, step);
    } catch (_e) {}
    setOnboardingStatus(userId, { completed: step === 'completed', step });
  }, [userId]);

  const completeOnboarding = useCallback(() => {
    setOnboardingCompleted(true);
    setOnboardingStep('completed');
    setTutorialCompleted(true);
    try {
      localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${userId}`, 'true');
      localStorage.setItem(`${ONBOARDING_STEP_PREFIX}${userId}`, 'completed');
      localStorage.setItem(`${STORAGE_KEYS.TUTORIAL}_${userId}`, 'true');
    } catch (_e) {}
    setOnboardingStatus(userId, { completed: true, step: 'completed' });
    setTutorialCompletion(userId, true);
  }, [userId]);

  const completeTutorial = useCallback(() => {
    completeOnboarding();
  }, [completeOnboarding]);

  const resetTutorial = useCallback(() => {
    setTutorialCompleted(false);
    setTutorialCompletion(userId, false);
  }, [userId]);

  // Helper to sync changes optimistically to LocalStorage & Firestore with automatic rollback + toast on failure
  const persistUserData = useCallback((
    newCat = categories,
    newTx = transactions,
    newBud = budgets,
    newSav = savingsGoals,
    newAcc = accounts,
    options = {}
  ) => {
    const rollbackSnapshot = options.rollbackSnapshot || {
      categories,
      transactions,
      budgets,
      savingsGoals,
      accounts
    };
    const errorMessage = options.errorMessage || 'Could not sync changes to cloud. Reverted your last edit.';

    const writeLocalCache = (snap) => {
      try {
        localStorage.setItem(`${STORAGE_KEYS.CATEGORIES}_${userId}`, JSON.stringify(snap.categories));
        localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(snap.transactions));
        localStorage.setItem(`${STORAGE_KEYS.BUDGETS}_${userId}`, JSON.stringify(snap.budgets));
        localStorage.setItem(`${STORAGE_KEYS.SAVINGS}_${userId}`, JSON.stringify(snap.savingsGoals));
        localStorage.setItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`, JSON.stringify(snap.accounts));
      } catch (e) {
        console.error('LocalStorage write error', e);
      }
    };

    const nextSnapshot = {
      categories: newCat,
      transactions: newTx,
      budgets: newBud,
      savingsGoals: newSav,
      accounts: newAcc
    };

    return runOptimisticMutation({
      applyOptimistic: () => {
        writeLocalCache(nextSnapshot);
      },
      syncRemote: (userId && db && !user?.isDemoUser)
        ? () => {
            const userDocRef = doc(db, 'users', userId);
            return setDoc(userDocRef, {
              categories: newCat,
              transactions: newTx,
              budgets: newBud,
              savingsGoals: newSav,
              accounts: newAcc,
              updatedAt: new Date().toISOString()
            }, { merge: true });
          }
        : null,
      rollback: (err) => {
        console.warn('Firestore sync error — rolling back optimistic change:', err);
        setCategories(rollbackSnapshot.categories);
        setTransactions(rollbackSnapshot.transactions);
        setBudgets(rollbackSnapshot.budgets);
        setSavingsGoals(rollbackSnapshot.savingsGoals);
        setAccounts(rollbackSnapshot.accounts);
        writeLocalCache(rollbackSnapshot);
      },
      onError: (msg) => {
        showError(msg);
      },
      errorMessage
    });
  }, [userId, user?.isDemoUser, categories, transactions, budgets, savingsGoals, accounts, showError]);

  /**
   * Syncs a completed wallet transfer into the active user's Finance Tracker
   * under the "Wallet transfer" category (`cat-wallet-transfer`).
   */
  const recordWalletTransferInTracker = useCallback((txItem) => {
    if (!txItem || !userId) return;
    const catList = ensureWalletTransferCategory(categories);
    setCategories(catList);
    setTransactions((prev) => {
      if (prev.some((t) => t.id === txItem.id || (t.walletReceiptId && t.walletReceiptId === txItem.walletReceiptId && t.type === txItem.type))) {
        return prev;
      }
      const updated = [txItem, ...prev];
      try {
        localStorage.setItem(`${STORAGE_KEYS.CATEGORIES}_${userId}`, JSON.stringify(catList));
        localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(updated));
      } catch {}
      if (userId && db && !user?.isDemoUser) {
        const userDocRef = doc(db, 'users', userId);
        setDoc(userDocRef, {
          categories: catList,
          transactions: updated,
          updatedAt: new Date().toISOString()
        }, { merge: true }).catch(() => {});
      }
      return updated;
    });
  }, [userId, user?.isDemoUser, categories]);

  // ==================== Financial Calculations (centralized) ====================
  const totalIncome = useMemo(() => calculateTotalIncome(transactions), [transactions]);
  const totalExpense = useMemo(() => calculateTotalExpenses(transactions), [transactions]);
  const totalBalance = useMemo(() => totalIncome - totalExpense, [totalIncome, totalExpense]);
  const totalAccountBalance = useMemo(() => calculateTotalAccountBalance(accounts), [accounts]);

  const totalSavedInGoals = useMemo(() =>
    savingsGoals.reduce((sum, s) => sum + Number(s.currentAmount || 0), 0),
    [savingsGoals]
  );

  const categorySpendingBreakdown = useMemo(() =>
    calculateCategorySpending(transactions, categories),
    [transactions, categories]
  );

  // ==================== Account CRUD ====================
  const addAccount = useCallback((newAccount) => {
    const now = new Date().toISOString();
    const account = {
      accountId: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      accountName: (newAccount.accountName || '').trim(),
      institution: (newAccount.institution || '').trim(),
      accountType: newAccount.accountType || 'savings',
      balance: Number(newAccount.balance) || 0,
      currency: newAccount.currency || 'RM',
      source: 'manual',
      createdAt: now,
      updatedAt: now
    };
    const updated = [...accounts, account];
    setAccounts(updated);
    persistUserData(categories, transactions, budgets, savingsGoals, updated);
    return account;
  }, [accounts, categories, transactions, budgets, savingsGoals, persistUserData]);

  const updateAccount = useCallback((accountId, updates) => {
    // e.g. Pay syncing the KampusKash balance for a real user, who has no such account
    if (!accounts.some(a => a.accountId === accountId)) return;
    const updated = accounts.map(a => {
      if (a.accountId !== accountId) return a;
      if (a.accountId === KAMPUSKASH_ACCOUNT_ID || a.accountType === KAMPUSKASH_ACCOUNT_TYPE || a.cannotDelete) {
        return {
          ...a,
          balance: Number(updates.balance ?? a.balance),
          updatedAt: new Date().toISOString()
        };
      }
      return { ...a, ...updates, balance: Number(updates.balance ?? a.balance), updatedAt: new Date().toISOString() };
    });
    setAccounts(updated);
    persistUserData(categories, transactions, budgets, savingsGoals, updated);
  }, [accounts, categories, transactions, budgets, savingsGoals, persistUserData]);

  const deleteAccount = useCallback((accountId) => {
    if (accountId === KAMPUSKASH_ACCOUNT_ID) return;
    const targetAcc = accounts.find(a => a.accountId === accountId);
    if (targetAcc && (targetAcc.accountType === KAMPUSKASH_ACCOUNT_TYPE || targetAcc.cannotDelete)) return;

    const updatedTx = transactions.map(t =>
      t.accountId === accountId ? { ...t, accountId: null, accountDeleted: true } : t
    );
    const updatedAccounts = accounts.filter(a => a.accountId !== accountId);
    setTransactions(updatedTx);
    setAccounts(updatedAccounts);
    persistUserData(categories, updatedTx, budgets, savingsGoals, updatedAccounts);
  }, [accounts, transactions, categories, budgets, savingsGoals, persistUserData]);

  // ==================== Transaction CRUD ====================
  const addTransaction = useCallback((newTx) => {
    const parsedAmount = Number(newTx?.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > MAX_TRANSACTION_AMOUNT) {
      throw new Error('Please enter a valid positive transaction amount.');
    }
    const created = {
      ...newTx,
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      amount: parsedAmount,
      date: newTx.date || getLocalDateString(),
      accountId: newTx.accountId || null,
      source: newTx.source || 'manual',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    let updatedAccounts = accounts;
    if (created.accountId) {
      updatedAccounts = accounts.map(a => {
        if (a.accountId === created.accountId) {
          let newBal = Number(a.balance);
          if (created.type === 'expense') newBal -= created.amount;
          else if (created.type === 'income') newBal += created.amount;
          return { ...a, balance: newBal, updatedAt: new Date().toISOString() };
        }
        return a;
      });
      setAccounts(updatedAccounts);
    }

    const updatedTx = [created, ...transactions];
    setTransactions(updatedTx);
    persistUserData(categories, updatedTx, budgets, savingsGoals, updatedAccounts);
  }, [transactions, accounts, categories, budgets, savingsGoals, persistUserData]);

  /**
   * Atomically saves a batch of transactions (e.g. from Kash AI Proposed Transactions Card)
   * using Firestore `writeBatch`, supporting per-row account selection and balance adjustments.
   */
  const addTransactionsBatch = useCallback(async (items = [], { source = 'ai_assistant', defaultNote = 'Created via Kash' } = {}) => {
    if (!Array.isArray(items) || items.length === 0) {
      return { savedCount: 0, transactions: [], totalAmount: 0 };
    }

    const nowIso = new Date().toISOString();
    const createdBatch = [];
    const accountDeltas = new Map();
    const fallbackOther = categories.find((c) => c.type === 'expense' && /other|general/i.test(String(c.name || '')))
      || categories.find((c) => c.type === 'expense')
      || OTHER_EXPENSE_CATEGORY;
    const fallbackIncome = categories.find((c) => c.type === 'income') || { id: 'cat-1', name: 'Allowance', type: 'income' };

    for (let i = 0; i < items.length; i += 1) {
      const raw = items[i];
      const parsedAmount = Number(raw?.amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > MAX_TRANSACTION_AMOUNT) {
        continue;
      }
      const roundedAmount = Math.round(parsedAmount * 100) / 100;
      const txType = raw?.type === 'income' ? 'income' : 'expense';
      const validCat = categories.find((c) => c.id === raw?.categoryId && (!c.type || c.type === txType));
      const resolvedCatId = validCat?.id || (txType === 'income' ? fallbackIncome.id : fallbackOther.id);
      const accId = raw?.accountId || null;

      if (accId) {
        const delta = txType === 'income' ? roundedAmount : -roundedAmount;
        accountDeltas.set(accId, (accountDeltas.get(accId) || 0) + delta);
      }

      createdBatch.push({
        id: `tx-ai-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        type: txType,
        title: String(raw?.title || (txType === 'income' ? 'Income' : 'Expense')).trim().slice(0, 100),
        amount: roundedAmount,
        categoryId: resolvedCatId,
        accountId: accId,
        date: raw?.date || getLocalDateString(),
        isRecurring: false,
        note: raw?.note || defaultNote,
        source,
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }

    if (createdBatch.length === 0) {
      return { savedCount: 0, transactions: [], totalAmount: 0 };
    }

    let updatedAccounts = accounts;
    const prevTransactions = transactions;
    const prevAccounts = accounts;
    if (accountDeltas.size > 0) {
      updatedAccounts = accounts.map((a) => {
        const delta = accountDeltas.get(a.accountId);
        if (!delta) return a;
        return {
          ...a,
          balance: Math.round((Number(a.balance || 0) + delta) * 100) / 100,
          updatedAt: nowIso
        };
      });
      setAccounts(updatedAccounts);
    }

    const updatedTx = [...createdBatch, ...transactions];
    setTransactions(updatedTx);

    try {
      localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(updatedTx));
      localStorage.setItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`, JSON.stringify(updatedAccounts));
    } catch (e) {
      console.error('LocalStorage AI batch write error', e);
    }

    if (userId && db && !user?.isDemoUser && typeof writeBatch === 'function') {
      try {
        const batch = writeBatch(db);
        const userDocRef = doc(db, 'users', userId);
        batch.set(
          userDocRef,
          {
            categories,
            transactions: updatedTx,
            budgets,
            savingsGoals,
            accounts: updatedAccounts,
            updatedAt: nowIso
          },
          { merge: true }
        );

        const batchLogId = `aibatch-${Date.now()}`;
        const batchLogRef = doc(db, 'users', userId, 'aiBatchLogs', batchLogId);
        batch.set(batchLogRef, {
          batchId: batchLogId,
          savedCount: createdBatch.length,
          source,
          createdAt: nowIso
        });

        await batch.commit();
      } catch (err) {
        setTransactions(prevTransactions);
        setAccounts(prevAccounts);
        try {
          localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(prevTransactions));
          localStorage.setItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`, JSON.stringify(prevAccounts));
        } catch {}
        showError('Failed to save transactions to cloud. Reverted batch.');
        throw err;
      }
    }

    const totalAmount = createdBatch.reduce((sum, tx) => sum + tx.amount, 0);
    return {
      savedCount: createdBatch.length,
      transactions: createdBatch,
      totalAmount: Math.round(totalAmount * 100) / 100
    };
  }, [userId, user?.isDemoUser, transactions, accounts, categories, budgets, savingsGoals, showError]);

  /**
   * Bulk-imports confirmed bank statement transactions using Firestore `writeBatch`
   * and atomically updates the target account balance if applicable.
   */
  const importTransactionsBatch = useCallback(async (items = [], { accountId = null, updateAccountBalance = true, sourceFileName = '' } = {}) => {
    if (!Array.isArray(items) || items.length === 0) {
      return { importedCount: 0, netDelta: 0 };
    }

    const nowIso = new Date().toISOString();
    const targetAccountId = accountId || null;
    const createdBatch = [];
    let netDelta = 0;

    for (let i = 0; i < items.length; i += 1) {
      const raw = items[i];
      const parsedAmount = Number(raw?.amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > MAX_TRANSACTION_AMOUNT) {
        continue;
      }
      const roundedAmount = Math.round(parsedAmount * 100) / 100;
      const txType = raw?.type === 'income' ? 'income' : 'expense';
      if (txType === 'income') netDelta += roundedAmount;
      else netDelta -= roundedAmount;

      createdBatch.push({
        id: `tx-stmt-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        type: txType,
        title: String(raw?.merchant || raw?.title || 'Bank Transaction').trim().slice(0, 100),
        amount: roundedAmount,
        categoryId: raw?.categoryId || categories[0]?.id || 'cat-6',
        accountId: targetAccountId,
        date: raw?.date || getLocalDateString(),
        isRecurring: false,
        note: raw?.note || (sourceFileName ? `Imported from ${sourceFileName}` : 'Imported from bank statement'),
        source: 'statement_import',
        createdAt: nowIso,
        updatedAt: nowIso
      });
    }

    if (createdBatch.length === 0) {
      return { importedCount: 0, netDelta: 0 };
    }

    let updatedAccounts = accounts;
    const prevTransactions = transactions;
    const prevAccounts = accounts;
    if (targetAccountId && updateAccountBalance) {
      updatedAccounts = accounts.map((a) => {
        if (a.accountId !== targetAccountId) return a;
        return {
          ...a,
          balance: Math.round((Number(a.balance || 0) + netDelta) * 100) / 100,
          updatedAt: nowIso
        };
      });
      setAccounts(updatedAccounts);
    }

    const updatedTx = [...createdBatch, ...transactions];
    setTransactions(updatedTx);

    try {
      localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(updatedTx));
      localStorage.setItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`, JSON.stringify(updatedAccounts));
    } catch (e) {
      console.error('LocalStorage batch write error', e);
    }

    if (userId && db && !user?.isDemoUser && typeof writeBatch === 'function') {
      try {
        const batch = writeBatch(db);
        const userDocRef = doc(db, 'users', userId);
        batch.set(
          userDocRef,
          {
            categories,
            transactions: updatedTx,
            budgets,
            savingsGoals,
            accounts: updatedAccounts,
            updatedAt: nowIso
          },
          { merge: true }
        );

        // Write an atomic statement import audit log under users/{userId}/statementImports
        const importLogId = `imp-${Date.now()}`;
        const importLogRef = doc(db, 'users', userId, 'statementImports', importLogId);
        batch.set(importLogRef, {
          importId: importLogId,
          accountId: targetAccountId,
          importedCount: createdBatch.length,
          netDelta: Math.round(netDelta * 100) / 100,
          createdAt: nowIso
        });

        await batch.commit();
      } catch (err) {
        setTransactions(prevTransactions);
        setAccounts(prevAccounts);
        try {
          localStorage.setItem(`${STORAGE_KEYS.TRANSACTIONS}_${userId}`, JSON.stringify(prevTransactions));
          localStorage.setItem(`${STORAGE_KEYS.ACCOUNTS}_${userId}`, JSON.stringify(prevAccounts));
        } catch {}
        showError('Failed to import statement to cloud. Reverted changes.');
        throw err;
      }
    }

    return {
      importedCount: createdBatch.length,
      netDelta: Math.round(netDelta * 100) / 100
    };
  }, [userId, user?.isDemoUser, transactions, accounts, categories, budgets, savingsGoals, showError]);

  const updateTransaction = useCallback((id, updatedTx) => {
    const parsedAmount = Number(updatedTx?.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > MAX_TRANSACTION_AMOUNT) {
      throw new Error('Please enter a valid positive transaction amount.');
    }
    const oldTx = transactions.find(t => t.id === id);
    let updatedAccounts = [...accounts];

    if (oldTx) {
      if (oldTx.accountId) {
        updatedAccounts = updatedAccounts.map(a => {
          if (a.accountId === oldTx.accountId) {
            let bal = Number(a.balance);
            if (oldTx.type === 'expense') bal += Number(oldTx.amount);
            else if (oldTx.type === 'income') bal -= Number(oldTx.amount);
            return { ...a, balance: bal, updatedAt: new Date().toISOString() };
          }
          return a;
        });
      }
      const newAccountId = updatedTx.accountId || null;
      if (newAccountId) {
        updatedAccounts = updatedAccounts.map(a => {
          if (a.accountId === newAccountId) {
            let bal = Number(a.balance);
            if (updatedTx.type === 'expense') bal -= parsedAmount;
            else if (updatedTx.type === 'income') bal += parsedAmount;
            return { ...a, balance: bal, updatedAt: new Date().toISOString() };
          }
          return a;
        });
      }
    }

    const updatedList = transactions.map(t =>
      t.id === id
        ? { ...t, ...updatedTx, amount: parsedAmount, accountId: updatedTx.accountId || null, updatedAt: new Date().toISOString() }
        : t
    );

    setAccounts(updatedAccounts);
    setTransactions(updatedList);
    persistUserData(categories, updatedList, budgets, savingsGoals, updatedAccounts);
  }, [transactions, accounts, categories, budgets, savingsGoals, persistUserData]);

  const deleteTransaction = useCallback((id) => {
    const tx = transactions.find(t => t.id === id);
    let updatedAccounts = accounts;

    if (tx && tx.accountId) {
      updatedAccounts = accounts.map(a => {
        if (a.accountId === tx.accountId) {
          let bal = Number(a.balance);
          if (tx.type === 'expense') bal += Number(tx.amount);
          else if (tx.type === 'income') bal -= Number(tx.amount);
          return { ...a, balance: bal, updatedAt: new Date().toISOString() };
        }
        return a;
      });
      setAccounts(updatedAccounts);
    }

    const updatedTx = transactions.filter(t => t.id !== id);
    setTransactions(updatedTx);
    persistUserData(categories, updatedTx, budgets, savingsGoals, updatedAccounts);
  }, [transactions, accounts, categories, budgets, savingsGoals, persistUserData]);

  // ==================== Category CRUD ====================
  const addCategory = useCallback((newCat) => {
    const cat = {
      ...newCat,
      id: `cat-${Date.now()}`,
      color: newCat.color || '#52B788'
    };
    const updated = [...categories, cat];
    setCategories(updated);
    persistUserData(updated, transactions, budgets, savingsGoals, accounts);
    return cat;
  }, [categories, transactions, budgets, savingsGoals, accounts, persistUserData]);

  const deleteCategory = useCallback((id) => {
    if (SYSTEM_CATEGORY_IDS.has(id)) return;
    const updatedCategories = categories.filter(c => c.id !== id);
    const updatedBudgets = budgets.filter(b => b.categoryId !== id);
    setCategories(updatedCategories);
    setBudgets(updatedBudgets);
    persistUserData(updatedCategories, transactions, updatedBudgets, savingsGoals, accounts);
  }, [categories, transactions, budgets, savingsGoals, accounts, persistUserData]);

  // ==================== Budget CRUD ====================
  const upsertBudget = useCallback((categoryId, monthlyLimit) => {
    let updated = [];
    const existingIndex = budgets.findIndex(b => b.categoryId === categoryId);
    if (existingIndex >= 0) {
      updated = [...budgets];
      updated[existingIndex] = { ...updated[existingIndex], monthlyLimit: Number(monthlyLimit) };
    } else {
      updated = [...budgets, { id: `b-${Date.now()}`, categoryId, monthlyLimit: Number(monthlyLimit) }];
    }
    setBudgets(updated);
    persistUserData(categories, transactions, updated, savingsGoals, accounts);
  }, [budgets, categories, transactions, savingsGoals, accounts, persistUserData]);

  const deleteBudget = useCallback((id) => {
    const updated = budgets.filter(b => b.id !== id);
    setBudgets(updated);
    persistUserData(categories, transactions, updated, savingsGoals, accounts);
  }, [budgets, categories, transactions, savingsGoals, accounts, persistUserData]);

  // ==================== Savings Goal CRUD ====================
  const addSavingsGoal = useCallback((newGoal) => {
    const goal = {
      ...newGoal,
      id: `s-${Date.now()}`,
      targetAmount: Math.max(0, Number(newGoal.targetAmount) || 0),
      currentAmount: Math.max(0, Number(newGoal.currentAmount || 0))
    };
    const updated = [...savingsGoals, goal];
    setSavingsGoals(updated);
    persistUserData(categories, transactions, budgets, updated, accounts);
  }, [savingsGoals, categories, transactions, budgets, accounts, persistUserData]);

  const updateSavingsGoal = useCallback((goalId, updates) => {
    const updated = savingsGoals.map(g =>
      g.id === goalId
        ? {
          ...g,
          ...updates,
          targetAmount: Math.max(0, Number(updates.targetAmount ?? g.targetAmount)),
          currentAmount: Math.max(0, Number(updates.currentAmount ?? g.currentAmount))
        }
        : g
    );
    setSavingsGoals(updated);
    persistUserData(categories, transactions, budgets, updated, accounts);
  }, [savingsGoals, categories, transactions, budgets, accounts, persistUserData]);

  const depositToSavingsGoal = useCallback((goalId, amount) => {
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0 || numAmount > MAX_TRANSACTION_AMOUNT) {
      throw new Error('Please enter a valid positive deposit amount.');
    }
    const updatedGoals = savingsGoals.map(g => {
      if (g.id === goalId) {
        return { ...g, currentAmount: Number(g.currentAmount || 0) + numAmount };
      }
      return g;
    });
    setSavingsGoals(updatedGoals);

    const goal = savingsGoals.find(g => g.id === goalId);
    let updatedTx = transactions;
    if (goal) {
      const depositTx = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: getLocalDateString(),
        title: `Savings Deposit: ${goal.title}`,
        amount: numAmount,
        type: 'expense',
        categoryId: 'cat-savings',
        accountId: null,
        isRecurring: false,
        source: 'manual',
        note: 'Deposit towards savings goal',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      updatedTx = [depositTx, ...transactions];
      setTransactions(updatedTx);
    }
    persistUserData(categories, updatedTx, budgets, updatedGoals, accounts);
  }, [savingsGoals, transactions, categories, budgets, accounts, persistUserData]);

  const deleteSavingsGoal = useCallback((id) => {
    const updated = savingsGoals.filter(g => g.id !== id);
    setSavingsGoals(updated);
    persistUserData(categories, transactions, budgets, updated, accounts);
  }, [savingsGoals, categories, transactions, budgets, accounts, persistUserData]);

  // ==================== Data Export (PDF library loaded on demand) ====================
  const exportToPDF = useCallback(async (currentUser) => {
    const { generateFinancialPDF } = await import('../utils/pdfExport');
    return generateFinancialPDF({
      transactions,
      categories,
      totalBalance,
      totalIncome,
      totalExpense,
      totalSavedInGoals,
      user: currentUser || user
    });
  }, [transactions, categories, totalBalance, totalIncome, totalExpense, totalSavedInGoals, user]);

  const exportToCSV = useCallback(() => {
    const headers = ['ID', 'Date', 'Type', 'Title', 'Amount (RM)', 'Category', 'Account', 'Source', 'Recurring', 'Note'];
    const rows = transactions.map(t => {
      const cat = categories.find(c => c.id === t.categoryId);
      const acc = accounts.find(a => a.accountId === t.accountId);
      return [
        sanitizeCsvCell(t.id),
        sanitizeCsvCell(t.date),
        sanitizeCsvCell(t.type),
        sanitizeCsvCell(t.title || ''),
        Number(t.amount || 0).toFixed(2),
        sanitizeCsvCell(cat ? cat.name : (t.category || 'Uncategorized')),
        sanitizeCsvCell(acc ? acc.accountName : 'Unassigned'),
        sanitizeCsvCell(t.source || 'manual'),
        t.isRecurring ? 'Yes' : 'No',
        sanitizeCsvCell(t.note || '')
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,'
      + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `kampuskash_transactions_${getLocalDateString()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [transactions, categories, accounts]);

  const exportJSONBackup = useCallback(() => {
    const dataBundle = {
      version: 2,
      exportDate: new Date().toISOString(),
      user: user?.username || 'Student',
      categories,
      transactions,
      budgets,
      savingsGoals,
      accounts
    };
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(dataBundle, null, 2))}`;
    const link = document.createElement('a');
    link.setAttribute('href', jsonString);
    link.setAttribute('download', `kampuskash_backup_${getLocalDateString()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [user, categories, transactions, budgets, savingsGoals, accounts]);

  const importJSONBackup = useCallback((jsonData) => {
    try {
      if (!jsonData || typeof jsonData !== 'object' || Array.isArray(jsonData)) return false;

      const MAX_RECORDS = 5000;
      const sanitizeList = (arr, fallback, validator) => {
        if (arr === undefined) return fallback;
        if (!Array.isArray(arr) || arr.length > MAX_RECORDS) throw new Error('Invalid backup array.');
        return arr.map((item) => stripDangerousKeys(item)).filter(validator);
      };

      const rawCategories = sanitizeList(
        jsonData.categories,
        categories,
        (c) => c && typeof c.id === 'string' && typeof c.name === 'string' && c.name.length <= 80 && (c.type === 'expense' || c.type === 'income')
      );
      const newCat = ensureWalletTransferCategory(rawCategories);

      const newTx = sanitizeList(
        jsonData.transactions,
        transactions,
        (t) =>
          t &&
          typeof t.id === 'string' &&
          typeof t.title === 'string' &&
          t.title.length <= 200 &&
          (t.type === 'expense' || t.type === 'income') &&
          Number.isFinite(Number(t.amount)) &&
          Number(t.amount) > 0 &&
          Number(t.amount) <= MAX_TRANSACTION_AMOUNT
      ).map((t) => ({ ...t, amount: Number(t.amount) }));

      const newBud = sanitizeList(
        jsonData.budgets,
        budgets,
        (b) =>
          b &&
          typeof b.categoryId === 'string' &&
          Number.isFinite(Number(b.monthlyLimit)) &&
          Number(b.monthlyLimit) > 0 &&
          Number(b.monthlyLimit) <= MAX_TRANSACTION_AMOUNT
      ).map((b) => ({ ...b, monthlyLimit: Number(b.monthlyLimit) }));

      const newSav = sanitizeList(
        jsonData.savingsGoals,
        savingsGoals,
        (g) =>
          g &&
          typeof g.id === 'string' &&
          typeof g.title === 'string' &&
          g.title.length <= 120 &&
          Number.isFinite(Number(g.targetAmount)) &&
          Number(g.targetAmount) > 0 &&
          Number(g.targetAmount) <= MAX_TRANSACTION_AMOUNT
      ).map((g) => ({
        ...g,
        targetAmount: Number(g.targetAmount),
        currentAmount: Math.max(0, Number.isFinite(Number(g.currentAmount)) ? Number(g.currentAmount) : 0)
      }));

      const newAcc = ensureKampusKashAccount(
        sanitizeList(
          jsonData.accounts,
          accounts,
          (a) =>
            a &&
            typeof a.accountId === 'string' &&
            typeof a.accountName === 'string' &&
            a.accountName.length <= 100 &&
            Number.isFinite(Number(a.balance))
        ).map((a) => ({ ...a, balance: Number(a.balance) }))
      );

      setCategories(newCat);
      setTransactions(newTx);
      setBudgets(newBud);
      setSavingsGoals(newSav);
      setAccounts(newAcc);
      persistUserData(newCat, newTx, newBud, newSav, newAcc);
      return true;
    } catch (err) {
      console.error('Failed to import JSON data', err);
      return false;
    }
  }, [categories, transactions, budgets, savingsGoals, accounts, persistUserData]);

  const value = useMemo(() => ({
    // State
    categories,
    transactions,
    budgets,
    savingsGoals,
    accounts,
    isLoading,
    loadError,
    // Computed
    totalBalance,
    totalIncome,
    totalExpense,
    totalAccountBalance,
    totalSavedInGoals,
    categorySpendingBreakdown,
    // Account CRUD
    addAccount,
    updateAccount,
    deleteAccount,
    // Transaction CRUD
    addTransaction,
    addTransactionsBatch,
    importTransactionsBatch,
    updateTransaction,
    deleteTransaction,
    recordWalletTransferInTracker,
    reloadFinanceFromStorage,
    // Category CRUD
    addCategory,
    deleteCategory,
    // Budget CRUD
    upsertBudget,
    deleteBudget,
    // Savings CRUD
    addSavingsGoal,
    updateSavingsGoal,
    depositToSavingsGoal,
    deleteSavingsGoal,
    // Export
    exportToPDF,
    exportToCSV,
    exportJSONBackup,
    importJSONBackup,
    // Tutorial & Onboarding
    tutorialCompleted,
    completeTutorial,
    resetTutorial,
    onboardingCompleted,
    onboardingStep,
    updateOnboardingStep,
    completeOnboarding
  }), [
    categories, transactions, budgets, savingsGoals, accounts, isLoading, loadError,
    totalBalance, totalIncome, totalExpense, totalAccountBalance, totalSavedInGoals, categorySpendingBreakdown,
    addAccount, updateAccount, deleteAccount,
    addTransaction, addTransactionsBatch, importTransactionsBatch, updateTransaction, deleteTransaction, recordWalletTransferInTracker, reloadFinanceFromStorage,
    addCategory, deleteCategory,
    upsertBudget, deleteBudget,
    addSavingsGoal, updateSavingsGoal, depositToSavingsGoal, deleteSavingsGoal,
    exportToPDF, exportToCSV, exportJSONBackup, importJSONBackup,
    tutorialCompleted, completeTutorial, resetTutorial,
    onboardingCompleted, onboardingStep, updateOnboardingStep, completeOnboarding
  ]);

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
}

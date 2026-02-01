
import React, { useState, useEffect, useCallback } from 'react';
import { analyzeReceipt } from './services/geminiService';
import { createGroup, getGroupStream, updateGroupItems, addParticipantToGroup, addItemsToGroup } from './services/firebase';
import type { Group, Item } from './types';
import HomeScreen from './components/HomeScreen';
import LoadingSpinner from './components/LoadingSpinner';
import OrganizerView from './components/OrganizerView';
import GuestView from './components/GuestView';
import BalanceView from './components/BalanceView';

type View = 'home' | 'processing' | 'organizer' | 'guest' | 'balance' | 'error';

const App: React.FC = () => {
    const [view, setView] = useState<View>('home');
    const [loadingMessage, setLoadingMessage] = useState('Analyse du ticket en cours...');
    const [groupId, setGroupId] = useState<string | null>(null);
    const [group, setGroup] = useState<Group | null>(null);
    const [initialItems, setInitialItems] = useState<Omit<Item, 'id' | 'claimedBy' | 'paidBy'>[]>([]);
    const [userName, setUserName] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const resetState = useCallback(() => {
        setView('home');
        setGroupId(null);
        setGroup(null);
        setInitialItems([]);
        setUserName(null);
        setError(null);
        window.location.hash = '';
    }, []);

    useEffect(() => {
        const handleHashChange = () => {
            const hash = window.location.hash.replace(/^#/, '');
            if (hash) {
                setGroupId(hash);
            } else {
                if (groupId) resetState();
            }
        };

        window.addEventListener('hashchange', handleHashChange);
        handleHashChange(); // Initial check

        return () => window.removeEventListener('hashchange', handleHashChange);
    }, [groupId, resetState]);

    useEffect(() => {
        if (!groupId) return;

        setLoadingMessage('Chargement du groupe...');
        setView('processing');
        const unsubscribe = getGroupStream(groupId, (data) => {
            if (data) {
                setGroup(data);
                const storedUserName = localStorage.getItem(`billsnap_username_${groupId}`);
                if (storedUserName) {
                    setUserName(storedUserName);
                }
                setView('guest');
            } else {
                setError(`Le groupe avec l'ID ${groupId} n'a pas été trouvé.`);
                setView('error');
            }
        });

        return () => unsubscribe();
    }, [groupId]);

    const handleScan = async (file: File) => {
        setLoadingMessage('Analyse du ticket en cours...');
        setView('processing');
        setError(null);
        try {
            const items = await analyzeReceipt(file);
            if (items.length === 0) {
                throw new Error("Aucun article n'a pu être extrait du ticket. Veuillez réessayer.");
            }
            setInitialItems(items);
            setView('organizer');
        } catch (err) {
            console.error(err);
            const errorMessage = err instanceof Error ? err.message : "Une erreur inconnue est survenue lors de l'analyse.";
            setError(errorMessage);
            setView('error');
        }
    };
    
    const handleAddingExpense = async (file: File) => {
        if (!userName || !groupId) return;
        setLoadingMessage('Analyse et ajout de la dépense...');
        setView('processing');
        try {
            const newItems = await analyzeReceipt(file);
            if (newItems.length === 0) {
                 throw new Error("Aucun article n'a pu être extrait du ticket.");
            }
            await addItemsToGroup(groupId, newItems, userName);
            setView('guest');
        } catch (err) {
            console.error(err);
            const errorMessage = err instanceof Error ? err.message : "Une erreur inconnue est survenue.";
            setError(errorMessage);
            setView('error');
        }
    }

    const handleGroupCreation = async (groupName: string, organizerName: string) => {
        setLoadingMessage('Création du groupe...');
        setView('processing');
        try {
            const newGroupId = await createGroup(groupName, initialItems, organizerName);
            localStorage.setItem(`billsnap_username_${newGroupId}`, organizerName);
            window.location.hash = `#${newGroupId}`;
        } catch (err) {
            console.error(err);
            setError("Impossible de créer le groupe. Veuillez réessayer.");
            setView('error');
        }
    };

    const handleJoinGroup = async (name: string) => {
        if (!groupId) return;
        setUserName(name);
        localStorage.setItem(`billsnap_username_${groupId}`, name);
        if(group && !group.participants.includes(name)){
             await addParticipantToGroup(groupId, name);
        }
    };
    
    const handleUpdateItems = async (items: Item[]) => {
        if (!groupId) return;
        await updateGroupItems(groupId, items);
    };

    const renderContent = () => {
        if (view === 'error') {
            return (
                <div className="text-center bg-white p-8 rounded-xl shadow-lg border-2 border-black max-w-md w-full">
                    <h2 className="text-2xl font-bold text-red-600 mb-4">Oups ! Une erreur est survenue.</h2>
                    <p className="text-gray-700 mb-6">{error}</p>
                    <button onClick={resetState} className="bg-black text-white font-bold py-3 px-6 rounded-lg text-lg transition-transform hover:scale-105 active:scale-95">
                        Retour à l'accueil
                    </button>
                </div>
            );
        }

        if (view === 'processing') {
            return <LoadingSpinner message={loadingMessage} />;
        }

        if (view === 'organizer') {
            return <OrganizerView items={initialItems} onSubmit={handleGroupCreation} />;
        }
        
        if (view === 'guest' && group) {
            return <GuestView group={group} userName={userName} onJoin={handleJoinGroup} onUpdateItems={handleUpdateItems} onShowBalance={() => setView('balance')} onAddExpense={handleAddingExpense} />;
        }
        
        if (view === 'balance' && group && userName) {
            return <BalanceView group={group} currentUser={userName} onBack={() => setView('guest')} />;
        }

        return <HomeScreen onScan={handleScan} />;
    };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4 text-gray-800">
            {renderContent()}
        </div>
    );
};

export default App;
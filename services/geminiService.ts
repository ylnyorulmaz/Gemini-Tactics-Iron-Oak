import { GoogleGenAI } from "@google/genai";
import { AIAction, GameState, Player, UnitType } from "../types";
import { UNIT_STATS } from "../constants";
import { generateAllPossibleActions } from "./gameEngine";

// Helper to summarize game state for the AI
const serializeGameState = (gameState: GameState, possibleActions: AIAction[]): string => {
  const myUnits = gameState.units.filter(u => u.owner === Player.AI);
  const enemyUnits = gameState.units.filter(u => u.owner === Player.HUMAN);

  const formatUnit = (u: any) => `ID:${u.id} ${u.type} HP:${u.hp}/${u.maxHp} Pos:(${u.position.x},${u.position.y})`;

  let summary = `
Current Turn: ${gameState.turnCount}
My Units (AI):
${myUnits.map(formatUnit).join('\n')}

Enemy Units (Human):
${enemyUnits.map(formatUnit).join('\n')}

Map Size: 8x8. 
Terrain Key: Hills give +1 Def, Forests give +2 Def.

Available Actions (Select the best one by Index):
`;

  possibleActions.forEach((action, index) => {
    summary += `[${index}] ${action.description}\n`;
  });

  return summary;
};

export const getBestMoveFromGemini = async (gameState: GameState): Promise<AIAction> => {
  // 1. Calculate all valid moves locally to ensure safety
  const possibleActions = generateAllPossibleActions(gameState, Player.AI);

  // If no actions, return a wait (shouldn't happen usually unless trapped)
  if (possibleActions.length === 0) {
    return { unitId: 'none', type: 'WAIT' as any, description: 'Pass' };
  }

  // 2. Construct prompt
  const stateSummary = serializeGameState(gameState, possibleActions);
  
  const systemInstruction = `
You are a grandmaster tactical AI for a grid-based strategy game.
Your goal is to eliminate all enemy units while preserving yours.
Evaluate the provided list of Valid Actions and select the absolute best one.
Consider terrain bonuses (Forests/Hills are good for defense), unit matchups (Cavalry is fast, Crossbow is ranged), and health.
Focus on killing low HP enemies to reduce their action economy.
Do not hallucinate moves. ONLY select from the provided index list.

Return valid JSON ONLY in this format:
{
  "actionIndex": number,
  "reasoning": "short explanation"
}
`;

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    const model = 'gemini-2.5-flash'; // Fast and smart enough for this
    const response = await ai.models.generateContent({
      model,
      contents: [{ parts: [{ text: stateSummary }] }],
      config: {
        systemInstruction,
        responseMimeType: 'application/json'
      }
    });

    const text = response.text;
    if (!text) throw new Error("Empty response from Gemini");

    const result = JSON.parse(text);
    const index = result.actionIndex;

    if (typeof index === 'number' && index >= 0 && index < possibleActions.length) {
      const chosen = possibleActions[index];
      console.log(`Gemini chose action ${index}: ${chosen.description}. Reason: ${result.reasoning}`);
      return chosen;
    } else {
      console.error("Gemini returned invalid index:", index);
      // Fallback: Attack if possible, otherwise move forward randomly
      return getFallbackAction(possibleActions);
    }

  } catch (error) {
    console.error("Gemini API Error:", error);
    return getFallbackAction(possibleActions);
  }
};

const getFallbackAction = (actions: AIAction[]): AIAction => {
  // Prefer attacks
  const attacks = actions.filter(a => a.type === 'ATTACK' || a.type === 'MOVE_AND_ATTACK');
  if (attacks.length > 0) return attacks[0];
  
  // Prefer moves
  const moves = actions.filter(a => a.type === 'MOVE');
  if (moves.length > 0) return moves[Math.floor(Math.random() * moves.length)];

  return actions[0];
};

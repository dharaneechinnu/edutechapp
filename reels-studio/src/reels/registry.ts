import type { ReelEntry } from "./defineReel";
import howChatGPTWorks from "./how-chatgpt-works/HowChatGPTWorks";
import nPlusOne from "./n-plus-one/NPlusOneQuery";
import rag from "./rag";
import url from "./url";
import api from "./api";
import git from "./git";
import aiImages from "./ai-images";
import sqlNosql from "./sql-nosql";
import bigO from "./big-o";
import passwordHashing from "./password-hashing";

/** Every reel in the studio, in the order they appear in Remotion Studio. */
export const REELS: ReelEntry[] = [howChatGPTWorks, nPlusOne, rag, url, api, git, aiImages, sqlNosql, bigO, passwordHashing];

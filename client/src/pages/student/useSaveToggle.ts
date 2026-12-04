import { useCallback } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '../../services/api';
import { savedJobService } from '../../services/miscService';

/** Save / unsave a job and report the result. Returns the new saved state (or the old one on failure). */
export function useSaveToggle() {
  return useCallback(async (jobId: string, saved: boolean) => {
    try {
      if (saved) await savedJobService.unsave(jobId);
      else await savedJobService.save(jobId);
      toast.success(saved ? 'Removed from saved jobs' : 'Job saved');
      return !saved;
    } catch (err) {
      toast.error(errorMessage(err));
      return saved;
    }
  }, []);
}

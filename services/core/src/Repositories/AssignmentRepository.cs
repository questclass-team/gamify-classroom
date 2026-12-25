using Microsoft.EntityFrameworkCore;
using Npgsql;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class AssignmentRepository : IAssignmentRepository
    {
        private readonly CoreDbContext _dbContext;

        public AssignmentRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public Task<AssignmentSubmission?> GetAsync(
            Guid activityId,
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.AssignmentSubmissions
                .SingleOrDefaultAsync(
                    submission => submission.ActivityId == activityId && submission.StudentId == studentId,
                    cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, AssignmentSubmission>> GetByActivityAsync(
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.AssignmentSubmissions
                .AsNoTracking()
                .Where(submission => submission.ActivityId == activityId)
                .ToDictionaryAsync(submission => submission.StudentId, cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, AssignmentSubmission>> GetByStudentAsync(
            Guid studentId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return new Dictionary<Guid, AssignmentSubmission>();
            }

            return await _dbContext.AssignmentSubmissions
                .AsNoTracking()
                .Where(submission => submission.StudentId == studentId && activityIds.Contains(submission.ActivityId))
                .ToDictionaryAsync(submission => submission.ActivityId, cancellationToken);
        }

        public async Task<IReadOnlyList<GradedWork>> GetGradedWorkAsync(
            IReadOnlyCollection<Guid> activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return [];
            }

            return await _dbContext.AssignmentSubmissions
                .Where(submission => activityIds.Contains(submission.ActivityId))
                .Where(submission => studentId == null || submission.StudentId == studentId)
                .Select(submission => new GradedWork(
                    submission.ActivityId,
                    submission.StudentId,
                    submission.SubmittedAt,
                    submission.Points,
                    submission.Feedback,
                    submission.GradedAt,
                    submission.GradedById))
                .ToListAsync(cancellationToken);
        }

        public async Task<SubmissionTallies> GetTalliesAsync(
            Guid groupId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default)
        {
            // Users has the soft delete filter: a deleted account is no longer one of the group's students.
            var students =
                from member in _dbContext.GroupMembers
                join user in _dbContext.Users on member.StudentId equals user.Id
                where member.GroupId == groupId
                select member.StudentId;

            var studentCount = await students.CountAsync(cancellationToken);

            if (activityIds.Count == 0)
            {
                return new SubmissionTallies(studentCount, new Dictionary<Guid, SubmissionTally>());
            }

            var tallies = await _dbContext.AssignmentSubmissions
                .Where(submission => activityIds.Contains(submission.ActivityId) && students.Contains(submission.StudentId))
                .GroupBy(submission => submission.ActivityId)
                .Select(group => new
                {
                    ActivityId = group.Key,
                    Submitted = group.Count(submission => submission.SubmittedAt != null),
                    Graded = group.Count(submission => submission.Points != null)
                })
                .ToDictionaryAsync(
                    row => row.ActivityId,
                    row => new SubmissionTally(row.Submitted, row.Graded),
                    cancellationToken);

            return new SubmissionTallies(studentCount, tallies);
        }

        public async Task<int> GetHighestPointsAsync(Guid activityId, CancellationToken cancellationToken = default)
        {
            return await _dbContext.AssignmentSubmissions
                .Where(submission => submission.ActivityId == activityId)
                .MaxAsync(submission => submission.Points, cancellationToken) ?? 0;
        }

        public async Task<IReadOnlyList<string>> GetFileKeysAsync(
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return [];
            }

            return await _dbContext.SubmissionFiles
                .Where(file => activityIds.Contains(file.ActivityId))
                .Select(file => file.Key)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, string>> GetDisplayNamesAsync(
            IReadOnlyCollection<Guid> userIds,
            CancellationToken cancellationToken = default)
        {
            if (userIds.Count == 0)
            {
                return new Dictionary<Guid, string>();
            }

            var users = await _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .Where(user => userIds.Contains(user.Id))
                .Select(user => new { user.Id, user.FirstName, user.LastName })
                .ToListAsync(cancellationToken);

            return users.ToDictionary(user => user.Id, user => $"{user.FirstName} {user.LastName}".Trim());
        }

        public void Add(AssignmentSubmission submission)
        {
            _dbContext.AssignmentSubmissions.Add(submission);
        }

        public void Remove(AssignmentSubmission submission)
        {
            _dbContext.AssignmentSubmissions.Remove(submission);
        }

        public async Task<bool> TrySaveChangesAsync(CancellationToken cancellationToken = default)
        {
            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                DetachChangedEntries();
                return false;
            }
            catch (DbUpdateException exception)
                when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // Another request handed in the first work of this student at the same moment.
                DetachChangedEntries();
                return false;
            }
        }

        private void DetachChangedEntries()
        {
            foreach (var entry in _dbContext.ChangeTracker.Entries().Where(entry => entry.State != EntityState.Unchanged).ToList())
            {
                entry.State = EntityState.Detached;
            }
        }
    }
}

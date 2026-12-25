using Microsoft.EntityFrameworkCore;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class QuizRepository : IQuizRepository
    {
        private readonly CoreDbContext _dbContext;

        public QuizRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public Task<TResult> ChangeAsync<TResult>(
            Guid activityId,
            Func<CourseActivity?, Task<TResult>> change,
            CancellationToken cancellationToken = default)
        {
            // Retries are enabled on the connection, so a transaction must run inside the execution strategy.
            var strategy = _dbContext.Database.CreateExecutionStrategy();

            return strategy.ExecuteAsync(async () =>
            {
                // Everything is read again under the lock, also when a failed try is repeated.
                _dbContext.ChangeTracker.Clear();

                await using var transaction = await _dbContext.Database.BeginTransactionAsync(cancellationToken);
                await _dbContext.Database.ExecuteSqlAsync(
                    $"SELECT 1 FROM core.course_activities WHERE id = {activityId} FOR UPDATE",
                    cancellationToken);

                var activity = await _dbContext.CourseActivities.SingleOrDefaultAsync(
                    candidate => candidate.Id == activityId && candidate.Kind == ActivityKinds.Quiz,
                    cancellationToken);
                var result = await change(activity);

                await _dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);

                return result;
            });
        }

        public async Task<IReadOnlyList<QuizQuestion>> GetQuestionsAsync(
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.QuizQuestions
                .AsNoTracking()
                .Where(question => question.ActivityId == activityId)
                .OrderBy(question => question.Position)
                .ToListAsync(cancellationToken);
        }

        public async Task ReplaceQuestionsAsync(
            Guid activityId,
            IReadOnlyCollection<QuizQuestion> questions,
            CancellationToken cancellationToken = default)
        {
            await _dbContext.QuizQuestions
                .Where(question => question.ActivityId == activityId)
                .ExecuteDeleteAsync(cancellationToken);

            _dbContext.QuizQuestions.AddRange(questions);
        }

        public Task<int> CountAttemptsAsync(Guid activityId, CancellationToken cancellationToken = default)
        {
            return _dbContext.QuizAttempts.CountAsync(attempt => attempt.ActivityId == activityId, cancellationToken);
        }

        public Task<QuizAttempt?> GetAttemptAsync(
            Guid activityId,
            Guid attemptId,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.QuizAttempts.SingleOrDefaultAsync(
                attempt => attempt.Id == attemptId && attempt.ActivityId == activityId,
                cancellationToken);
        }

        public async Task<IReadOnlyList<QuizAttempt>> GetAttemptsAsync(
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.QuizAttempts
                .Where(attempt => attempt.ActivityId == activityId)
                .OrderBy(attempt => attempt.Number)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<QuizAttempt>> GetSubmittedAttemptsAsync(
            IReadOnlyCollection<Guid> activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return [];
            }

            return await _dbContext.QuizAttempts
                .AsNoTracking()
                .Where(attempt => activityIds.Contains(attempt.ActivityId) && attempt.SubmittedAt != null)
                .Where(attempt => studentId == null || attempt.StudentId == studentId)
                .Select(attempt => new QuizAttempt
                {
                    Id = attempt.Id,
                    ActivityId = attempt.ActivityId,
                    StudentId = attempt.StudentId,
                    Number = attempt.Number,
                    StartedAt = attempt.StartedAt,
                    SubmittedAt = attempt.SubmittedAt,
                    Points = attempt.Points
                })
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<QuizAttempt>> GetAttemptsOfStudentAsync(
            Guid studentId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return [];
            }

            return await _dbContext.QuizAttempts
                .Where(attempt => attempt.StudentId == studentId && activityIds.Contains(attempt.ActivityId))
                .OrderBy(attempt => attempt.Number)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, int>> CountStudentsWhoSubmittedAsync(
            Guid groupId,
            IReadOnlyCollection<Guid> activityIds,
            CancellationToken cancellationToken = default)
        {
            if (activityIds.Count == 0)
            {
                return new Dictionary<Guid, int>();
            }

            // Users has the soft delete filter: a deleted account is no longer one of the group's students.
            var students =
                from member in _dbContext.GroupMembers
                join user in _dbContext.Users on member.StudentId equals user.Id
                where member.GroupId == groupId
                select member.StudentId;

            return await _dbContext.QuizAttempts
                .Where(attempt => activityIds.Contains(attempt.ActivityId) &&
                    attempt.SubmittedAt != null &&
                    students.Contains(attempt.StudentId))
                .GroupBy(attempt => attempt.ActivityId)
                .Select(group => new
                {
                    ActivityId = group.Key,
                    Students = group.Select(attempt => attempt.StudentId).Distinct().Count()
                })
                .ToDictionaryAsync(row => row.ActivityId, row => row.Students, cancellationToken);
        }

        public async Task<IReadOnlyList<QuizParticipant>> FindOverdueAsync(
            DateTimeOffset deadlineBefore,
            IReadOnlyCollection<Guid>? activityIds,
            Guid? studentId,
            CancellationToken cancellationToken = default)
        {
            var overdue = _dbContext.QuizAttempts
                .Where(attempt => attempt.SubmittedAt == null && attempt.Deadline < deadlineBefore);

            if (activityIds is not null)
            {
                overdue = overdue.Where(attempt => activityIds.Contains(attempt.ActivityId));
            }

            if (studentId is not null)
            {
                overdue = overdue.Where(attempt => attempt.StudentId == studentId);
            }

            return await overdue
                .OrderBy(attempt => attempt.Deadline)
                .Select(attempt => new QuizParticipant(attempt.ActivityId, attempt.StudentId))
                .ToListAsync(cancellationToken);
        }

        public async Task AddAttemptAsync(QuizAttempt attempt, CancellationToken cancellationToken = default)
        {
            await _dbContext.SaveChangesAsync(cancellationToken);
            _dbContext.QuizAttempts.Add(attempt);
        }

        public Task<QuizReward?> GetRewardAsync(
            Guid activityId,
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.QuizRewards.SingleOrDefaultAsync(
                reward => reward.ActivityId == activityId && reward.StudentId == studentId,
                cancellationToken);
        }

        public void AddReward(QuizReward reward)
        {
            _dbContext.QuizRewards.Add(reward);
        }

        public async Task<IReadOnlyList<WaitingQuizReward>> FindWaitingRewardsAsync(
            int limit,
            CancellationToken cancellationToken = default)
        {
            return await (
                    from reward in _dbContext.QuizRewards
                    join activity in _dbContext.CourseActivities on reward.ActivityId equals activity.Id
                    join section in _dbContext.CourseSections on activity.SectionId equals section.Id
                    where reward.PendingReward != null
                    orderby EF.Functions.Random()
                    select new WaitingQuizReward(section.GroupId, reward))
                .AsNoTracking()
                .Take(limit)
                .ToListAsync(cancellationToken);
        }
    }
}

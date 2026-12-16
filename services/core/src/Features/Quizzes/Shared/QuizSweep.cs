using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.Shared
{
    /// <summary>
    /// What happens to quizzes without anyone asking: attempts whose time ran out are closed and graded (the student may
    /// have closed the browser), and points Game has not confirmed yet are sent again.
    /// </summary>
    public sealed class QuizSweep
    {
        /// <summary>The most rewards sent in one run.</summary>
        public const int RewardsPerRun = 100;

        private readonly QuizAttemptCloser _attemptCloser;
        private readonly IQuizRepository _quizRepository;
        private readonly QuizRewards _quizRewards;

        public QuizSweep(QuizAttemptCloser attemptCloser, IQuizRepository quizRepository, QuizRewards quizRewards)
        {
            _attemptCloser = attemptCloser;
            _quizRepository = quizRepository;
            _quizRewards = quizRewards;
        }

        public async Task RunAsync(CancellationToken cancellationToken = default)
        {
            await _attemptCloser.CloseOverdueAsync(activityIds: null, studentId: null, cancellationToken);

            foreach (var waiting in await _quizRepository.FindWaitingRewardsAsync(RewardsPerRun, cancellationToken))
            {
                // Game is most likely down: the next run tries again.
                if (!await _quizRewards.SendAsync(waiting.GroupId, waiting.Reward, cancellationToken))
                {
                    return;
                }
            }
        }
    }

    /// <summary>Runs <see cref="QuizSweep"/> every minute.</summary>
    public sealed class QuizSweepService : BackgroundService
    {
        public static readonly TimeSpan Period = TimeSpan.FromMinutes(1);

        private readonly IServiceScopeFactory _scopeFactory;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<QuizSweepService> _logger;

        public QuizSweepService(
            IServiceScopeFactory scopeFactory,
            TimeProvider timeProvider,
            ILogger<QuizSweepService> logger)
        {
            _scopeFactory = scopeFactory;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(Period, _timeProvider);

            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    await using var scope = _scopeFactory.CreateAsyncScope();
                    await scope.ServiceProvider.GetRequiredService<QuizSweep>().RunAsync(stoppingToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException || !stoppingToken.IsCancellationRequested)
                {
                    // An unhandled exception here would stop the whole service; the next run tries again.
                    _logger.LogError(exception, "Closing overdue quiz attempts and sending their points failed.");
                }
            }
        }
    }
}

using System.Net;
using QuestClass.Core.Common.Game;
using QuestClass.Core.Entities;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Quizzes
{
    /// <summary>Attempts whose time runs out, and the points a score sends to Game.</summary>
    public sealed class QuizClosingTests : QuizTestBase
    {
        private static readonly TimeSpan _longAgo = TimeSpan.FromMinutes(-5);

        /// <summary>Past the deadline, but a submit is still taken.</summary>
        private static readonly TimeSpan _withinGrace = TimeSpan.FromSeconds(-5);

        public QuizClosingTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task OverdueAttempt_ShouldBeClosedWithTheSavedAnswersByTheNextRead()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4", "2");
            await SetDeadlineAsync(sheet.Attempt.Id, _longAgo);

            var mine = await GetMyQuizAsync();

            var attempt = mine.Attempts.ShouldHaveSingleItem();
            (attempt.Points, attempt.TimedOut, attempt.SubmittedAt).ShouldBe((3.5m, true, attempt.Deadline));
            mine.Score.ShouldBe(3.5m);
        }

        [Fact]
        public async Task OverdueAttempt_ShouldBeClosedForTheTeacherToo()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4");
            await SetDeadlineAsync(sheet.Attempt.Id, _longAgo);

            (await GetResultsAsync()).Students.Single().Score.ShouldBe(2);
            (await SendAsAsync(Teacher, HttpMethod.Get, $"{SetupUrl}/attempts/{sheet.Attempt.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        [Fact]
        public async Task Sweep_ShouldCloseOverdueAttemptsAndSendTheirPointsWithoutAnyRequest()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var overdue = await StartAsync();
            await SaveAnswersAsync(overdue, "4", "2", "6");
            await SetDeadlineAsync(overdue.Attempt.Id, _longAgo);
            var other = await AddUserAsync("pzielinski");
            await AddGroupMemberAsync(Group, other);
            await StartAsync(other);

            await SweepAsync();

            Game.Recorded.ShouldHaveSingleItem().Points.ShouldBe(5);
            (await QuizInCourseAsync(Student)).MyResult!.Points.ShouldBe(5);
            (await QuizInCourseAsync(Teacher)).SubmissionCounts!.Submitted.ShouldBe(1);
            (await GetMyQuizAsync(other)).Attempts.Single().SubmittedAt.ShouldBeNull();
        }

        [Fact]
        public async Task Submit_JustAfterTheDeadline_ShouldStillTakeTheAnswers()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SetDeadlineAsync(sheet.Attempt.Id, _withinGrace);
            await SweepAsync();

            var mine = await SubmitAsync(sheet, "4");

            var attempt = mine.Attempts.ShouldHaveSingleItem();
            (attempt.Points, attempt.TimedOut).ShouldBe((2, true));
            attempt.SubmittedAt!.Value.ShouldBeGreaterThan(attempt.Deadline!.Value);
        }

        [Fact]
        public async Task Submit_LongAfterTheDeadline_ShouldReturn409AndCountTheSavedAnswers()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4");
            await SetDeadlineAsync(sheet.Attempt.Id, _longAgo);

            var response = await TrySubmitAsync(sheet, picked: ["4", "2", "6"]);

            (await response.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Quiz.AttemptFinished");
            (await GetMyQuizAsync()).Score.ShouldBe(2);
        }

        [Fact]
        public async Task Start_JustAfterTheDeadline_ShouldCloseTheOldAttemptAndStartANewOne()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var first = await StartAsync();
            await SaveAnswersAsync(first, "4");
            await SetDeadlineAsync(first.Attempt.Id, _withinGrace);

            var second = await StartAsync();

            (second.Attempt.Number, second.Answers.Count).ShouldBe((2, 0));
            (await GetMyQuizAsync()).Attempts.Select(attempt => (attempt.Number, attempt.Points, attempt.TimedOut))
                .ShouldBe([(1, 2, true), (2, null, false)]);
        }

        [Fact]
        public async Task Start_JustAfterTheDeadlineOfTheLastAttempt_ShouldLeaveItToBeSubmitted()
        {
            await GivenQuizAsync(attemptsAllowed: 1, timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SetDeadlineAsync(sheet.Attempt.Id, _withinGrace);

            (await (await TryStartAsync()).ShouldBeProblemAsync(HttpStatusCode.Conflict))
                .Title().ShouldBe("Quiz.NoAttemptsLeft");

            (await SubmitAsync(sheet, "4")).Score.ShouldBe(2);
        }

        [Fact]
        public async Task ArchivedGroup_ShouldStillCloseAnOverdueAttempt()
        {
            await GivenQuizAsync(timeLimitMinutes: 20);
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4");
            await ArchiveGroupAsync();
            await SetDeadlineAsync(sheet.Attempt.Id, _longAgo);

            (await GetMyQuizAsync()).Score.ShouldBe(2);
        }

        [Fact]
        public async Task Submit_ShouldSendTheScoreInWholePointsToGame()
        {
            await GivenQuizAsync(title: "Arytmetyka");

            await TakeAsync("4", "2");

            Game.Recorded.ShouldBe([
                new GameReward(Group.Id, Student.Id, 4, "Test: Arytmetyka", $"quiz:{QuizId}:{Student.Id}:4", "core")
            ]);
        }

        [Fact]
        public async Task LaterAttempts_ShouldSendOnlyWhatTheScoreHasGained()
        {
            await GivenQuizAsync(attemptsAllowed: 4, grading: "last");

            await TakeAsync("4");
            await TakeAsync();
            await TakeAsync("4");
            await TakeAsync("4", "2", "6");

            Game.Recorded.Select(reward => reward.Points).Order().ShouldBe([2, 3]);
        }

        [Fact]
        public async Task AttemptWorthNothing_ShouldSendNothing()
        {
            await GivenQuizAsync();

            await TakeAsync("3");
            await SweepAsync();

            Game.Recorded.ShouldBeEmpty();
        }

        [Fact]
        public async Task WhenGameIsDown_ThePointsShouldWaitForTheSweep()
        {
            await GivenQuizAsync();
            Game.Available = false;

            (await TakeAsync("4")).Score.ShouldBe(2);
            await SweepAsync();
            Game.Recorded.ShouldBeEmpty();

            Game.Available = true;
            await SweepAsync();
            await SweepAsync();

            Game.Recorded.ShouldHaveSingleItem().Points.ShouldBe(2);
        }

        [Fact]
        public async Task AfterGamesAnswerWasLost_ThePointsShouldNotCountTwice()
        {
            await GivenQuizAsync(title: "Arytmetyka");
            Game.LosesAnswers = true;
            await TakeAsync("4");

            // The repeated reward must be the same one, also after the quiz got another title and the score grew.
            (await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{QuizId}", new { title = "Liczby" }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            await TakeAsync("4", "2", "6");
            Game.LosesAnswers = false;
            await SweepAsync();

            Game.Recorded.Select(reward => (reward.Points, reward.Reason)).Order()
                .ShouldBe([(2, "Test: Arytmetyka"), (3, "Test: Liczby")]);
        }

        [Fact]
        public async Task ManyStudentsAtTheSameMoment_ShouldEachGetTheirPointsOnce()
        {
            await GivenQuizAsync();
            var students = new List<User>();

            for (var index = 0; index < 8; index++)
            {
                var student = await AddUserAsync($"student{index}");
                await AddGroupMemberAsync(Group, student);
                students.Add(student);
            }

            await Task.WhenAll(students.Select(async student =>
                (await TrySubmitAsync(await StartAsync(student), student, "4")).StatusCode.ShouldBe(HttpStatusCode.OK)));

            Game.Recorded.Select(reward => (reward.StudentId, reward.Points))
                .ShouldBe(students.Select(student => (student.Id, 2)), ignoreOrder: true);
        }
    }
}

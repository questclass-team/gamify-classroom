using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.SubmitWork
{
    /// <summary>Hands a student's work in, or replaces the current hand-in.</summary>
    public sealed class SubmitWorkHandler
    {
        public const string FilesField = "Files";
        public const string SubmissionField = "Submission";

        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IMediaStorage _mediaStorage;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<SubmitWorkHandler> _logger;

        public SubmitWorkHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            IMediaStorage mediaStorage,
            TimeProvider timeProvider,
            ILogger<SubmitWorkHandler> logger)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _mediaStorage = mediaStorage;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <remarks><see cref="SubmitWorkValidator"/> has already checked the answer's length.</remarks>
        public async Task<Result<SubmissionResponse>> HandleAsync(
            Guid groupId,
            Guid studentId,
            Guid activityId,
            SubmitWorkRequest request,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForHandingInAsync(groupId, studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<SubmissionResponse>.Failure(target.Error);
            }

            var assignment = target.Value.Activity;
            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);
            var now = _timeProvider.GetUtcNow().ToDatabasePrecision();

            if (SubmissionRules.CannotChange(assignment, submission, now) is { } closed)
            {
                return Result<SubmissionResponse>.Failure(closed);
            }

            var currentFiles = submission?.Files ?? [];
            var kept = KeptFiles(currentFiles, request.KeepFileIds ?? []);

            if (kept is null)
            {
                return Invalid(FilesField, "A file to keep is not part of the current hand-in.");
            }

            var newFiles = request.Files ?? [];
            var check = await CheckAsync(CourseText.Clean(request.Text), newFiles, kept.Count, cancellationToken);

            if (check.IsFailure)
            {
                return Result<SubmissionResponse>.Failure(check.Error);
            }

            var added = await StoreAsync(activityId, studentId, newFiles, check.Value, now, cancellationToken);
            var dropped = currentFiles.Where(file => !kept.Contains(file)).ToList();

            if (submission is null)
            {
                submission = new AssignmentSubmission { ActivityId = activityId, StudentId = studentId };
                _assignmentRepository.Add(submission);
            }

            submission.SubmittedAt = now;
            submission.Text = CourseText.Clean(request.Text);

            foreach (var file in dropped)
            {
                submission.Files.Remove(file);
            }

            submission.Files.AddRange(added);

            if (!await _assignmentRepository.TrySaveChangesAsync(cancellationToken))
            {
                DeleteStored(added);
                return Result<SubmissionResponse>.Failure(AssignmentErrors.ChangedMeanwhile());
            }

            DeleteStored(dropped);

            _logger.LogInformation(
                "Assignment work handed in. ActivityId: {ActivityId}, StudentId: {StudentId}, Files: {FileCount}",
                activityId,
                studentId,
                submission.Files.Count);

            return Result<SubmissionResponse>.Success(
                submission.ToResponse(studentId, assignment.DueAt, new Dictionary<Guid, string>()));
        }

        /// <summary>The current files named by the ids, or null when an id is not one of them.</summary>
        private static List<SubmissionFile>? KeptFiles(IReadOnlyList<SubmissionFile> currentFiles, IReadOnlyList<string> keepIds)
        {
            var kept = new List<SubmissionFile>();

            foreach (var id in keepIds.Distinct())
            {
                var file = Guid.TryParse(id, out var fileId)
                    ? currentFiles.SingleOrDefault(candidate => candidate.Id == fileId)
                    : null;

                if (file is null)
                {
                    return null;
                }

                kept.Add(file);
            }

            return kept;
        }

        /// <summary>The checked new files, in order: at most 5 files in all, each by the course file rules, not empty.</summary>
        private static async Task<Result<IReadOnlyList<CheckedUpload>>> CheckAsync(
            string text,
            IReadOnlyList<IFormFile> newFiles,
            int keptCount,
            CancellationToken cancellationToken)
        {
            if (newFiles.Count + keptCount > AssignmentSubmission.FilesMax)
            {
                return Invalid<IReadOnlyList<CheckedUpload>>(
                    FilesField,
                    $"Attach at most {AssignmentSubmission.FilesMax} files.");
            }

            var checkedFiles = new List<CheckedUpload>();

            foreach (var file in newFiles)
            {
                var upload = await CourseUploads.CheckActivityFileAsync(file, cancellationToken);

                if (upload.IsFailure)
                {
                    return Invalid<IReadOnlyList<CheckedUpload>>(
                        FilesField,
                        $"{CourseUploads.FileName(file)}: {upload.Error.Message}");
                }

                checkedFiles.Add(upload.Value);
            }

            if (newFiles.Count + keptCount == 0 && text.Length == 0)
            {
                return Invalid<IReadOnlyList<CheckedUpload>>(
                    SubmissionField,
                    "Attach a file or type an answer before handing in.");
            }

            return Result<IReadOnlyList<CheckedUpload>>.Success(checkedFiles);
        }

        private async Task<List<SubmissionFile>> StoreAsync(
            Guid activityId,
            Guid studentId,
            IReadOnlyList<IFormFile> files,
            IReadOnlyList<CheckedUpload> checkedFiles,
            DateTimeOffset now,
            CancellationToken cancellationToken)
        {
            var stored = new List<SubmissionFile>();

            try
            {
                for (var index = 0; index < files.Count; index++)
                {
                    var file = files[index];
                    string key;

                    await using (var content = file.OpenReadStream())
                    {
                        key = await _mediaStorage.SaveAsync(
                            MediaFolders.Submissions,
                            checkedFiles[index].Extension,
                            content,
                            cancellationToken);
                    }

                    stored.Add(new SubmissionFile
                    {
                        ActivityId = activityId,
                        StudentId = studentId,
                        Key = key,
                        Name = CourseUploads.FileName(file),
                        Size = file.Length,
                        ContentType = checkedFiles[index].ContentType,
                        // Keeps the order of the form in a list sorted by the time a file was added (PostgreSQL
                        // stores microseconds).
                        AddedAt = now.AddMicroseconds(index)
                    });
                }
            }
            catch
            {
                DeleteStored(stored);
                throw;
            }

            return stored;
        }

        private void DeleteStored(IEnumerable<SubmissionFile> files)
        {
            foreach (var file in files)
            {
                _mediaStorage.Delete(file.Key);
            }
        }

        private static Result<SubmissionResponse> Invalid(string field, string message)
        {
            return Result<SubmissionResponse>.Failure(Error.InvalidField(field, message));
        }

        private static Result<T> Invalid<T>(string field, string message)
        {
            return Result<T>.Failure(Error.InvalidField(field, message));
        }
    }
}
